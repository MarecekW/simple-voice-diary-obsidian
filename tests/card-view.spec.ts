import { describe, expect, it } from "vitest";

import { readNote } from "../src/blocks";
import { cardView } from "../src/card-view";
import type { Entry } from "../src/list";
import type { Player } from "../src/player";
import { entry } from "./fakes";

type Shown = Parameters<typeof cardView>[0];
const diary = (
  change: Partial<Shown> = {},
  entries: Entry[] = [entry("a")],
): Shown => ({
  entry: (id) => entries.find((e) => e.id === id),
  tagsOf: (e) =>
    e.tags.map((name) => ({ name, displayName: name, color: "sage" })),
  account: { server: "s", name: "Sam" },
  signedIn: true,
  problem: null,
  askedAt: 100,
  isAsking: false,
  ...change,
});
const still: Pick<Player, "state" | "trouble"> = {
  state: { id: null, phase: "paused", isSlow: false, part: 0, at: 0 },
  trouble: null,
};
const saved = readNote(
  "id: 01a2b9fa-585b-7074-8d8a-493337adbc70\n2026-12-28 08:15 · 1:03:42 · Saved title\n    Saved note.",
);
const card = {
  id: "a",
  saved,
  day: "2026-12-28",
  since: 50,
  today: "2026-12-28",
};

describe("a card", () => {
  it("shows what the server says before what the note has saved", () => {
    expect(cardView(diary(), still, card)).toMatchObject({
      title: "Morning walk",
      when: "08:15",
      length: 222,
      key: "play",
      message: null,
      canSeek: true,
      mark: null,
    });
    expect(cardView(diary(), still, { ...card, day: null }).when).toBe(
      "Monday, 28 December, 08:15",
    );
  });

  it.each([
    [
      { deletedAt: "2026" },
      "Deleted. You can restore it in the app, under Recently deleted.",
    ],
    [
      { audioStatus: "awaiting_upload" },
      "Not uploaded yet. Open the app on the device that recorded it.",
    ],
    [{ audioStatus: "processing" }, "The server is still preparing it"],
    [{ audioStatus: "failed" }, "The server could not read this recording"],
  ] as [Partial<Entry>, string][])(
    "cannot be played with %o",
    (change, message) => {
      expect(
        cardView(diary({}, [entry("a", change)]), still, card),
      ).toMatchObject({
        message,
        key: "none",
        canSeek: false,
      });
    },
  );

  it("shows the saved text when the entry is not known", () => {
    expect(
      cardView(diary({ problem: "offline" }, []), still, card),
    ).toMatchObject({
      title: "Saved title",
      when: "2026-12-28 08:15",
      note: "Saved note.",
      length: 3822,
      message: null,
      key: "play",
    });
  });

  it("says that an entry is gone only when the server was asked since the card was drawn", () => {
    const gone = "This voice note is not in your diary";
    expect(cardView(diary({}, []), still, card).message).toBe(gone);
    expect(
      cardView(diary({ askedAt: 40 }, []), still, card).message,
    ).toBeNull();
    expect(
      cardView(diary({ isAsking: true }, []), still, card).message,
    ).toBeNull();
    expect(
      cardView(diary({ problem: "offline" }, []), still, card).message,
    ).toBeNull();
  });

  it("follows the player", () => {
    const at = (state: Partial<Player["state"]>) =>
      cardView(
        diary(),
        { ...still, state: { ...still.state, id: "a", ...state } },
        card,
      );
    expect(at({ phase: "loading", isSlow: true, part: 0.4 })).toMatchObject({
      key: "stop",
      message: "Loading… 40%",
      canSeek: true,
    });
    expect(at({ phase: "loading", part: 0 })).toMatchObject({
      key: "pause",
      message: null,
    });
    expect(at({ phase: "loading", isSlow: true, part: 0 }).message).toBe(
      "Loading…",
    );
    expect(at({ phase: "playing", at: 3 })).toMatchObject({
      key: "pause",
      mark: "playing",
      at: 3,
    });
    expect(at({ phase: "paused", at: 3 })).toMatchObject({
      key: "play",
      mark: "paused",
    });
    expect(at({ phase: "paused", at: 0 }).mark).toBeNull();
    // What is here already can be heard to its end.
    expect(
      cardView(
        diary({ signedIn: false, problem: "signedOut" }),
        {
          ...still,
          state: { id: "a", phase: "playing", isSlow: false, part: 1, at: 3 },
        },
        card,
      ).key,
    ).toBe("pause");
  });

  it("says what went wrong, on its own card only", () => {
    const trouble = { id: "a", why: "offline" } as const;
    expect(cardView(diary(), { ...still, trouble }, card).key).toBe("again");
    expect(
      cardView(
        diary({}, [entry("b")]),
        { ...still, trouble },
        { ...card, id: "b" },
      ).key,
    ).toBe("play");
    expect(cardView(diary({ signedIn: false }), still, card).key).toBe("none");
    expect(cardView(diary(), still, { ...card, id: null }).key).toBe("none");
  });
});
