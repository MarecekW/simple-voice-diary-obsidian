import type { Editor, MarkdownFileInfo } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Actions } from "../src/actions";
import { noteBlock, readNote } from "../src/blocks";
import type VoiceDiaryPlugin from "../src/main";
import type { Place } from "../src/note-edits";
import { connect } from "../src/server";
import { asking, entry, type Reply } from "./fakes";
import type { SuggestModal } from "./obsidian";
import { Modal, notices } from "./obsidian";
import { editorWith, vaultWith } from "./vault";

const ID = "01a2b9fa-585b-7074-8d8a-493337adbc70";
const ENTRY = entry(ID, { tags: ["walk"] });
const TAG = { name: "walk", displayName: "walk", color: null };
const BLOCK = noteBlock(ENTRY, [TAG]);
const SOURCE = BLOCK.split("\n").slice(1, -1).join("\n");
const COPY =
  "**Morning walk** · 2026-12-28 08:15\n![[2026-12-28_08-15_Morning walk.m4a]]";

function world(
  text: string,
  reply: () => Reply | Promise<Reply>,
  open: string[] = [],
) {
  const v = vaultWith({ "a.md": text, "b.md": "Other" }, open);
  const { ask, sent } = asking(reply);
  const preferences = { recordings: "copy", folder: "" };
  const plugin = {
    app: v.app,
    preferences,
    today: () => "2026-12-28",
    dayNames: {
      dayOf: () => null,
      isTemplate: (path: string) => path === "Templates/Daily.md",
    },
    diary: {
      account: {} as object | null,
      signedIn: true,
      problem: null as string | null,
      refreshNow: vi.fn(async () => undefined),
      api: () => connect(ask, "https://diary.example.com"),
      entry: (): typeof ENTRY | undefined => ENTRY,
      entries: [ENTRY],
      tagsOf: () => [TAG],
      noteRefusal: () => "offline",
    },
  };
  const place = (line: number | null): Place => ({
    file: v.file("a.md"),
    language: "voice-note",
    source: SOURCE,
    line: () => line,
  });
  return {
    ...v,
    sent,
    preferences,
    diary: plugin.diary,
    place,
    actions: new Actions(plugin as unknown as VoiceDiaryPlugin),
  };
}
const sound = (): Reply => ({ status: 200, bytes: new Uint8Array(10) });

beforeEach(() => {
  notices.length = 0;
  Modal.closesLate = false;
});

describe("copying from a card", () => {
  it("puts the copy where the card was", async () => {
    const w = world(`Before\n\n${BLOCK}\n\nAfter`, sound);
    await w.actions.copyFromCard(ENTRY, { place: w.place(2), ofMany: false });
    expect(w.text("a.md")).toBe(`Before\n\n${COPY}\n\nAfter`);
    expect(w.recordings()).toHaveLength(1);
  });

  it("fetches nothing for a block it could not change", async () => {
    const w = world(`> ${BLOCK}`, sound);
    await w.actions.copyFromCard(ENTRY, {
      place: w.place(null),
      ofMany: false,
    });
    expect([w.sent.length, w.recordings(), notices.length]).toEqual([0, [], 1]);
  });

  it("takes the file back when the block went meanwhile", async () => {
    const w = world(BLOCK, async () => {
      await w.app.vault.process(w.file("a.md"), () => "Rewritten");
      return sound();
    });
    await w.actions.copyFromCard(ENTRY, { place: w.place(0), ofMany: false });
    expect([w.text("a.md"), w.recordings(), notices.length]).toEqual([
      "Rewritten",
      [],
      1,
    ]);
  });

  it.each([
    ["at once", false],
    ["after sliding away", true],
  ])("does nothing more once it is cancelled, %s", async (_, closesLate) => {
    Modal.closesLate = closesLate;
    const w = world(BLOCK, sound);
    const createBinary = w.app.vault.createBinary.bind(w.app.vault);
    w.app.vault.createBinary = async (...given) => {
      Modal.open?.close();
      return createBinary(...given);
    };
    await w.actions.copyFromCard(ENTRY, { place: w.place(0), ofMany: false });
    expect([w.text("a.md"), w.recordings(), notices]).toEqual([BLOCK, [], []]);
  });
});

describe("a recording that is in the vault already", () => {
  // SHA-256 of the ten empty bytes that `sound` sends.
  const known = {
    ...ENTRY,
    audioSize: 10,
    audioSha256:
      "01d448afd928065458cf670b60f5a594d735af0172c8d67f22a81680132681ca",
  };
  const with_ = async (name: string, bytes = new ArrayBuffer(10)) => {
    const w = world(BLOCK, sound);
    await w.app.vault.createBinary(name, bytes);
    return w;
  };

  it("is used again, under whatever name, and nothing is fetched", async () => {
    const w = await with_("Music/Renamed.m4a");
    await w.actions.copyFromCard(known, { place: w.place(0), ofMany: false });
    expect(w.text("a.md")).toContain("![[Music/Renamed.m4a]]");
    expect([w.sent.length, w.recordings()]).toEqual([0, ["Music/Renamed.m4a"]]);
  });

  it("is never taken away when the note could not be changed", async () => {
    const w = await with_("Renamed.m4a");
    w.app.vault.process = () => Promise.reject(new Error("deleted"));
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    await w.actions.copyFromCard(known, { place: w.place(0), ofMany: false });
    expect([w.recordings(), notices.length]).toEqual([["Renamed.m4a"], 1]);
    logged.mockRestore();
  });

  it("is used after the sign-in has ended", async () => {
    const w = await with_("Renamed.m4a");
    w.diary.api = () => null as never;
    await w.actions.copyFromCard(known, { place: w.place(0), ofMany: false });
    expect(w.text("a.md")).toContain("![[Renamed.m4a]]");
    expect(notices).toEqual([]);
  });

  it("changes nothing when cancelled while it is compared", async () => {
    const w = await with_("Renamed.m4a");
    const readBinary = w.app.vault.readBinary.bind(w.app.vault);
    w.app.vault.readBinary = async (file) => {
      Modal.open?.close();
      return readBinary(file);
    };
    await w.actions.copyFromCard(known, { place: w.place(0), ofMany: false });
    expect([w.text("a.md"), w.recordings(), w.sent.length]).toEqual([
      BLOCK,
      ["Renamed.m4a"],
      0,
    ]);
  });

  it("is not another of the same size", async () => {
    const w = await with_("Other.m4a", new Uint8Array(10).fill(1).buffer);
    await w.actions.copyFromCard(known, { place: w.place(0), ofMany: false });
    expect(w.recordings()).toHaveLength(2);
  });
});

describe("a note that goes away", () => {
  it("is said, and the copy is taken back", async () => {
    const w = world(BLOCK, sound);
    const place = w.place(0);
    w.app.vault.process = () => Promise.reject(new Error("deleted"));
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    await w.actions.copyFromCard(ENTRY, { place, ofMany: false });
    expect([w.recordings(), notices.length]).toEqual([[], 1]);
    await w.actions.remove(place);
    expect(notices).toHaveLength(2);
    logged.mockRestore();
  });
});

describe("the copy command", () => {
  const run = async (w: ReturnType<typeof world>) => {
    const editor = editorWith(BLOCK) as unknown as Editor;
    expect(w.actions.copyAtCursor(editor, w.file("a.md"), false)).toBe(true);
    await new Promise((done) => setTimeout(done, 5));
  };

  it("says that an entry is gone only after the server's answer", async () => {
    const w = world(BLOCK, sound);
    w.diary.entry = () => undefined;
    await run(w);
    expect(w.diary.refreshNow).toHaveBeenCalledOnce();
    expect(notices.join()).toContain("no longer in your diary");
  });

  it("does not say so to someone who is signed out", async () => {
    const w = world(BLOCK, sound);
    w.diary.entry = () => undefined;
    w.diary.account = null;
    await run(w);
    w.diary.account = {};
    w.diary.problem = "offline";
    await run(w);
    expect(notices).toHaveLength(2);
    expect(notices.join()).not.toContain("no longer in your diary");
  });
});

describe("the day's block", () => {
  it("never brings a date, which a template would hand on", () => {
    const editor = editorWith("");
    world("", sound).actions.insertDay(editor as unknown as Editor);
    expect(editor.getValue()).toBe("```voice-daily\n```\n");
  });
});

describe("a command", () => {
  const DAY = "```voice-daily\n```";
  it("finds its block again after lines came above it, if there is only one", async () => {
    const w = world(DAY, sound);
    const place = w.actions.dayPlace(DAY, w.file("a.md"), 0);
    expect(place?.line(`new\n\n${DAY}`)).toBe(2);
    expect(place?.line(`new\n\n${DAY}\n\n${DAY}`)).toBe(0);
  });
});

describe("inserting", () => {
  const choose = (w: ReturnType<typeof world>, editor: unknown) => {
    w.actions.insert(
      editor as Editor,
      (w.views[0] ?? {
        file: w.file("a.md"),
        editor,
      }) as unknown as MarkdownFileInfo,
    );
    (
      Modal.open as SuggestModal & {
        onChooseSuggestion: (row: unknown) => void;
      }
    ).onChooseSuggestion({ of: ENTRY });
  };
  const settled = () => new Promise((done) => setTimeout(done, 5));

  it("never puts a copy into another note", async () => {
    const w = world(
      "",
      async () => {
        const [view] = w.views;
        if (view !== undefined) view.file = w.file("b.md");
        return sound();
      },
      ["a.md"],
    );
    const editor = w.views[0]?.editor as ReturnType<typeof editorWith>;
    choose(w, editor);
    await settled();
    expect([editor.getValue(), w.recordings(), notices.length]).toEqual([
      "",
      [],
      1,
    ]);
  });

  it("starts at the beginning of an indented empty line", async () => {
    const w = world("", sound);
    w.preferences.recordings = "play";
    const editor = editorWith("One\n\t\nTwo", { line: 1, ch: 1 });
    choose(w, editor);
    expect(editor.getValue()).toBe(`One\n${BLOCK}\nTwo`);
    expect(readNote(SOURCE).id).toBe(ID);
  });
});
