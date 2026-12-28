import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Diary } from "../src/diary";
import { Player } from "../src/player";
import { connect } from "../src/server";
import { asking, entry, type Reply } from "./fakes";

/** The browser's audio element, as far as the player uses it. */
class FakeAudio extends EventTarget {
  static refusal: Error | null = null;
  src = "";
  currentTime = 0;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  volume = 1;
  paused = true;
  async play(): Promise<void> {
    if (FakeAudio.refusal !== null) throw FakeAudio.refusal;
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  removeAttribute(): void {
    this.src = "";
  }
  load(): void {
    this.currentTime = 0;
  }
}

const SOUND: Reply = { status: 200, bytes: new Uint8Array(10) };
let made: string[];
let freed: string[];
beforeEach(() => {
  made = [];
  freed = [];
  FakeAudio.refusal = null;
  vi.stubGlobal("Audio", FakeAudio);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    made.push(`blob:${made.length}`);
    return made.at(-1) ?? "";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(
    (url) => void freed.push(url),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function playerWith(reply: () => Reply | Promise<Reply>, isSignedIn = true) {
  const api = connect(asking(reply).ask, "https://diary.example.com");
  const noteRefusal = vi.fn((refusal: { status: number }) =>
    refusal.status === 401 ? "signedOut" : "offline",
  );
  const diary = {
    api: () => (isSignedIn ? api : null),
    entry: () => entry("a"),
    loudnessMatching: true,
    noteRefusal,
  };
  return { player: new Player(diary as unknown as Diary), noteRefusal };
}
const settled = () => new Promise((done) => setTimeout(done, 5));

describe("the player", () => {
  it("gets a recording, plays it, and frees it for the next", async () => {
    const { player } = playerWith(() => SOUND);
    player.press("a");
    expect(player.state.phase).toBe("loading");
    await settled();
    expect(player.state).toMatchObject({ id: "a", phase: "playing" });
    player.press("a");
    expect(player.state.phase).toBe("paused");
    player.press("b");
    await settled();
    expect(player.state).toMatchObject({ id: "b", phase: "playing" });
    expect([made.length, freed]).toEqual([2, ["blob:0"]]);
  });

  it("pauses and goes on from anywhere, once something is held", async () => {
    const { player } = playerWith(() => SOUND);
    expect(player.pressHeld(true)).toBe(false);
    player.press("a");
    expect(player.pressHeld(false)).toBe(false);
    await settled();
    expect([player.pressHeld(true), player.state.phase]).toEqual([
      true,
      "playing",
    ]);
    player.pressHeld(false);
    expect(player.state.phase).toBe("paused");
    player.pressHeld(false);
    await settled();
    expect(player.state.phase).toBe("playing");
  });

  it("gives up on one that is on its way", async () => {
    const { player } = playerWith(() => SOUND);
    player.press("a");
    player.press("a");
    await settled();
    expect([player.state.id, made]).toEqual([null, []]);
  });

  it("says that it is loading only when that takes long", async () => {
    vi.useFakeTimers();
    try {
      let come = (): void => undefined;
      const { player } = playerWith(
        () => new Promise((resolve) => (come = () => resolve(SOUND))),
      );
      player.press("a");
      await vi.advanceTimersByTimeAsync(300);
      expect(player.state).toMatchObject({ phase: "loading", isSlow: false });
      player.press("b");
      await vi.advanceTimersByTimeAsync(300);
      expect(player.state).toMatchObject({ id: "b", isSlow: false });
      await vi.advanceTimersByTimeAsync(200);
      expect(player.state).toMatchObject({ id: "b", isSlow: true });
      come();
      await vi.advanceTimersByTimeAsync(10);
      expect(player.state.phase).toBe("playing");
    } finally {
      vi.useRealTimers();
    }
  });

  it("plays only the last one asked for", async () => {
    const { player } = playerWith(() => SOUND);
    player.press("a");
    player.press("b");
    await settled();
    expect([player.state.id, made.length]).toEqual(["b", 1]);
  });

  it.each([
    [404, { code: "not_found" }, "gone"],
    [409, { code: "entry.deleted" }, "gone"],
    [409, { code: "audio.not_ready" }, "notReady"],
    // A proxy's own page, while the server behind it is down.
    [404, undefined, "offline"],
  ])("reads %i %o as %s", async (status, json, why) => {
    const { player } = playerWith(() => ({ status, json }));
    player.press("a");
    await settled();
    expect(player.trouble).toEqual({ id: "a", why });
  });

  it("leaves an ended sign-in to the diary, so that nothing stays after the next", async () => {
    const { player, noteRefusal } = playerWith(() => ({
      status: 401,
      json: { code: "auth.required" },
    }));
    player.press("a");
    await settled();
    expect(noteRefusal).toHaveBeenCalledOnce();
    expect([player.trouble, player.state.id]).toEqual([null, null]);
    const { player: signedOut } = playerWith(() => SOUND, false);
    signedOut.press("a");
    expect([signedOut.trouble, signedOut.state.id]).toEqual([null, null]);
  });

  it("keeps a recording the device would not start by itself, for the next press", async () => {
    const { player } = playerWith(() => SOUND);
    FakeAudio.refusal = new DOMException("", "NotAllowedError");
    player.press("a");
    await settled();
    expect(player.state).toMatchObject({ id: "a", phase: "paused" });
    FakeAudio.refusal = null;
    player.press("a");
    await settled();
    expect([player.state.phase, made.length]).toEqual(["playing", 1]);
  });
});
