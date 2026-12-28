// What a card shows, worked out from the diary, the player and the text saved in the note.
import { cardColor, localParts, type TagColor } from "@repo/core";

import type { SavedNote } from "./blocks";
import type { Diary } from "./diary";
import type { Entry, Tag } from "./list";
import type { Player, Trouble } from "./player";
import { dayText, t, type TextKey } from "./texts";

export type CardView = {
  entry: Entry | undefined;
  /** Null for an entry without a title. */
  title: string | null;
  when: string;
  tags: Tag[];
  color: TagColor | null;
  note: string;
  /** Said in place of the time and the tags. */
  message: string | null;
  key: "play" | "pause" | "stop" | "again" | "none";
  mark: "playing" | "paused" | null;
  /** Seconds. */
  at: number;
  length: number | null;
  canSeek: boolean;
};

const TROUBLE: Record<Trouble, [TextKey, "again" | "none"]> = {
  offline: ["card.offline", "again"],
  server: ["card.failed", "again"],
  unplayable: ["card.failed", "again"],
  notReady: ["card.notReady", "again"],
  gone: ["card.gone", "none"],
};

/** Why an entry cannot be played whatever the connection; null when it can. */
function withoutSound(entry: Entry): TextKey | null {
  if (entry.deletedAt !== null) return "card.trash";
  switch (entry.audioStatus) {
    case "awaiting_upload":
      return "card.waiting";
    case "processing":
      return "card.processing";
    case "failed":
      return "card.broken";
    case "ready":
      return null;
  }
}

function lengthOf(saved: string): number | null {
  if (saved === "") return null;
  return saved.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
}

export function cardView(
  diary: Pick<
    Diary,
    | "entry"
    | "tagsOf"
    | "signedIn"
    | "problem"
    | "askedAt"
    | "isAsking"
    | "account"
  >,
  player: Pick<Player, "state" | "trouble">,
  card: {
    id: string | null;
    saved: SavedNote | null;
    /** The day the note is about: a card of that day shows only its time. */
    day: string | null;
    /** When the card was drawn: only an answer since then can say that its entry is gone. */
    since: number;
    today: string;
  },
): CardView {
  const { id, saved } = card;
  const entry = id === null ? undefined : diary.entry(id);
  const tags = entry === undefined ? [] : diary.tagsOf(entry);
  const held = id !== null && player.state.id === id ? player.state : null;
  const loaded = held !== null && held.phase !== "loading";

  let message: string | null = null;
  let key: CardView["key"] = "play";
  const block = (text: TextKey, face: CardView["key"] = "none"): void => {
    message = t(text);
    key = face;
  };
  const silent = entry === undefined ? null : withoutSound(entry);
  if (id === null) block("card.noId");
  else if (held?.phase === "loading") {
    key = held.isSlow ? "stop" : "pause";
    // A short recording comes in one piece: "0 %" until its end would look stuck.
    if (held.isSlow)
      message =
        held.part === 0
          ? t("card.loading")
          : t("card.loadingPart", { part: Math.round(held.part * 100) });
  } else if (loaded) key = held.phase === "playing" ? "pause" : "play";
  else if (silent !== null) block(silent);
  else if (!diary.signedIn) block("card.signIn");
  else if (diary.problem === "outdated") block("card.outdated");
  else if (diary.problem === "password") block("card.password");
  else if (player.trouble?.id === id) block(...TROUBLE[player.trouble.why]);
  else if (
    entry === undefined &&
    diary.problem === null &&
    !diary.isAsking &&
    (diary.askedAt ?? 0) >= card.since
  )
    block("card.gone");

  return {
    entry,
    title:
      entry === undefined
        ? saved === null || saved.name === ""
          ? null
          : saved.name
        : entry.title,
    when:
      entry === undefined
        ? (saved?.when ?? "")
        : whenText(entry, card.day, card.today),
    tags,
    color: cardColor(tags),
    note: entry === undefined ? (saved?.note ?? "") : (entry.note ?? "").trim(),
    message,
    key,
    mark: !loaded
      ? null
      : held.phase === "playing"
        ? "playing"
        : held.at > 0
          ? "paused"
          : null,
    at: held?.at ?? 0,
    length:
      entry === undefined || entry.audioDurationMs === null
        ? lengthOf(saved?.length ?? "")
        : entry.audioDurationMs / 1000,
    // One on its way plays from there once it is here.
    canSeek: !["again", "none"].includes(key),
  };
}

function whenText(entry: Entry, day: string | null, today: string): string {
  const { date, time } = localParts(entry.pinnedAt, entry.pinnedTz);
  return date === day ? time : `${dayText(date, today)}, ${time}`;
}
