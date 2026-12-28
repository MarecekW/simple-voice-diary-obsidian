// The one player. It belongs to the plugin, not to a card: a card scrolled away or a note closed
// does not stop it, and two recordings never play at once.
import { gainFor } from "@repo/core";

import { isAboutSignIn, type Diary, type Problem } from "./diary";
import { fetchRecording, whyNot } from "./recording";
import { SPEEDS } from "./preferences";

/** Not what the diary says itself, which would outlast the next sign-in here. */
export type Trouble =
  | Exclude<Problem, "signedOut" | "outdated" | "password">
  | "gone"
  | "notReady"
  | "unplayable";

export type Playing = {
  /** The recording the player holds or is getting. */
  id: string | null;
  phase: "loading" | "playing" | "paused";
  /** On its way for so long that the user should be told. */
  isSlow: boolean;
  /** How much of it has come, from 0 to 1. */
  part: number;
  /** Seconds. */
  at: number;
};

const NOTHING: Playing = {
  id: null,
  phase: "paused",
  isSlow: false,
  part: 0,
  at: 0,
};
/** Most recordings are there sooner: said at once, it would only flash. */
const SLOW_MS = 400;

export class Player {
  private readonly audio: HTMLAudioElement;
  private url: string | null = null;
  private run = 0;
  private readonly listeners = new Set<() => void>();
  state: Playing = NOTHING;
  /** Why the last recording asked for did not play. */
  trouble: { id: string; why: Trouble } | null = null;
  speed = 1;

  constructor(private readonly diary: Diary) {
    this.audio = new Audio();
    this.audio.addEventListener("play", () => this.set({ phase: "playing" }));
    this.audio.addEventListener("pause", () => this.set({ phase: "paused" }));
    this.audio.addEventListener("timeupdate", () =>
      this.set({ at: this.audio.currentTime }),
    );
    this.audio.addEventListener("ended", () => {
      this.audio.currentTime = 0;
      this.set({ phase: "paused", at: 0 });
    });
    this.audio.addEventListener("error", () => {
      if (this.url !== null && this.state.id !== null)
        this.fail(this.state.id, "unplayable");
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
  /** Events of the element while a recording is on its way are about the one before it. */
  private set(change: Partial<Playing>): void {
    if (this.url === null) return;
    this.state = { ...this.state, ...change };
    this.changed();
  }

  /** The key of a card: plays, pauses, or gives up on a recording that is on its way. */
  press(id: string): void {
    if (this.state.id !== id) void this.play(id, 0);
    else if (this.state.phase === "loading") this.stop();
    else if (this.state.phase === "playing") this.audio.pause();
    else void this.go(this.run);
  }

  /** Pauses what plays, or goes on with it. False when nothing is held. */
  pressHeld(isChecking: boolean): boolean {
    const { id, phase } = this.state;
    if (id === null || phase === "loading") return false;
    if (!isChecking) this.press(id);
    return true;
  }

  /** Moves to a second of the recording; one that is not held yet plays from there. */
  seek(id: string, at: number): void {
    if (this.state.id !== id) void this.play(id, at);
    else if (this.state.phase === "loading") this.state = { ...this.state, at };
    else {
      this.audio.currentTime = at;
      this.set({ at });
    }
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.audio.playbackRate = speed;
    this.changed();
  }
  nextSpeed(): void {
    const at = SPEEDS.findIndex((speed) => speed === this.speed);
    this.setSpeed(SPEEDS[(at + 1) % SPEEDS.length] ?? 1);
  }

  /** Lets go of the recording and of one on its way. */
  stop(): void {
    this.run += 1;
    this.release();
    this.state = NOTHING;
    this.trouble = null;
    this.changed();
  }
  private release(): void {
    const { url } = this;
    this.url = null;
    this.audio.pause();
    this.audio.removeAttribute("src");
    // Without it the element keeps the whole recording in memory.
    this.audio.load();
    if (url !== null) URL.revokeObjectURL(url);
  }

  private async play(id: string, at: number): Promise<void> {
    this.stop();
    const { run } = this;
    const api = this.diary.api();
    if (api === null) return;
    this.state = { id, phase: "loading", isSlow: false, part: 0, at };
    this.changed();
    window.setTimeout(() => {
      if (run !== this.run || this.state.phase !== "loading") return;
      this.state = { ...this.state, isSlow: true };
      this.changed();
    }, SLOW_MS);
    const recording = await fetchRecording(
      api,
      id,
      () => run === this.run,
      (part) => {
        this.state = { ...this.state, part };
        this.changed();
      },
    );
    if (recording === null || run !== this.run) return;
    if (!(recording instanceof Blob)) {
      const why = whyNot(recording, this.diary, api);
      if (isAboutSignIn(why)) this.stop();
      else this.fail(id, why);
      return;
    }
    this.url = URL.createObjectURL(recording);
    this.audio.src = this.url;
    // A new source starts at the default rate.
    this.audio.defaultPlaybackRate = this.speed;
    this.audio.playbackRate = this.speed;
    const loudness = this.diary.entry(id)?.audioLoudnessLufs ?? null;
    this.audio.volume = gainFor(loudness, this.diary.loudnessMatching);
    this.audio.currentTime = this.state.at;
    await this.go(run);
  }

  private async go(run: number): Promise<void> {
    try {
      await this.audio.play();
    } catch (error) {
      const { id } = this.state;
      if (run !== this.run || id === null) return;
      const name = error instanceof Error ? error.name : "";
      // Paused before it began; or a phone that wants sound to start right at a tap: the
      // recording is here now, and the next press plays it.
      if (name === "AbortError" || name === "NotAllowedError")
        this.set({ phase: "paused" });
      else {
        console.error(
          "Simple Voice Diary: the recording cannot be played",
          error,
        );
        this.fail(id, "unplayable");
      }
    }
  }

  private fail(id: string, why: Trouble): void {
    this.stop();
    this.trouble = { id, why };
    this.changed();
  }
}
