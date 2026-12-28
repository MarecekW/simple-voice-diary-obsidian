import { describe, expect, it } from "vitest";

import {
  copiedText,
  dayBlock,
  findBlock,
  findBlocks,
  noteBlock,
  onOwnLines,
  readDay,
  readNote,
  recordingName,
} from "../src/blocks";
import { entry } from "./fakes";

const ID = "01a2b9fa-585b-7074-8d8a-493337adbc70";
const tag = (displayName: string) => ({
  name: displayName,
  displayName,
  color: null,
});
const inside = (block: string) =>
  findBlocks(block, "voice-note")[0]?.source ?? "none";

describe("the block of an entry", () => {
  it("is what was agreed", () => {
    const written = noteBlock(
      entry(ID, { note: "Two ideas for the garden." }),
      [tag("walk"), tag("ideas")],
    );
    expect(written).toBe(
      [
        "```voice-note",
        `id: ${ID}`,
        "2026-12-28 08:15 · 3:42 · Morning walk · walk, ideas",
        "    Two ideas for the garden.",
        "```",
      ].join("\n"),
    );
    expect(readNote(inside(written))).toEqual({
      id: ID,
      when: "2026-12-28 08:15",
      length: "3:42",
      name: "Morning walk · walk, ideas",
      note: "Two ideas for the garden.",
    });
  });

  it("holds any note: backticks, empty lines, a line like ours", () => {
    const note = "one\n```\ncode\n~~~\n\n  indented\nid: not-this";
    const written = noteBlock(entry(ID, { note }), []);
    expect(findBlocks(`${written}\n\nafter`, "voice-note")).toHaveLength(1);
    expect(readNote(inside(written))).toMatchObject({ id: ID, note });
  });

  it("holds any title", () => {
    const of = (title: string | null) =>
      readNote(inside(noteBlock(entry(ID, { title }), []))).name;
    expect(of("A · B")).toBe("A · B");
    expect(of("two\nlines")).toBe("two lines");
    expect(of(null)).toBe("");
    expect(
      readNote(inside(noteBlock(entry(ID, { audioDurationMs: null }), []))),
    ).toMatchObject({
      length: "",
      name: "Morning walk",
    });
  });

  it("is read when a hand has changed it", () => {
    expect(readNote(`\nid:  ${ID.toUpperCase()} `).id).toBe(ID);
    expect(readNote("no id here").id).toBeNull();
    // As Obsidian gives a block that stands in a list.
    expect(
      readNote(
        `  id: ${ID}\n  2026-12-28 08:15 · 3:42 · Walk\n      Words.\n        more`,
      ),
    ).toMatchObject({ id: ID, name: "Walk", note: "Words.\n  more" });
  });
});

describe("a copied recording", () => {
  it("is ordinary text around an ordinary embed", () => {
    const one = entry(ID, { note: "Words.\n" });
    expect(copiedText(one, "![[a.m4a]]")).toBe(
      "**Morning walk** · 2026-12-28 08:15\n![[a.m4a]]\nWords.",
    );
    expect(copiedText(entry(ID, { title: null }), "![[a.m4a]]")).toBe(
      "2026-12-28 08:15\n![[a.m4a]]",
    );
    expect(recordingName(one)).toBe("2026-12-28_08-15_Morning walk.m4a");
  });
});

it("lets no text of a server end the block it is written into", () => {
  const bad = entry(`${ID}\n\`\`\`\nout`, {
    title: "a\r```\rout",
    note: "hello\r```\r\nout\r\n```",
  });
  const lines = noteBlock(bad, [tag("x\r```")]).split(/\r\n?|\n/);
  expect(lines.filter((line) => /^ {0,3}`{3}/.test(line))).toEqual([
    "```voice-note",
    "```",
  ]);
  expect(lines.at(-1)).toBe("```");
});

describe("the day of a day block", () => {
  it("is the one in the note's name, and a line of the block goes before it", () => {
    expect(readDay("", "2026-12-28")).toEqual({ date: "2026-12-28" });
    expect(readDay("date: 2026-12-01\n", "2026-12-28")).toEqual({
      date: "2026-12-01",
    });
    expect(readDay("", null)).toEqual({ missing: true });
  });

  it("says a line it does not know", () => {
    expect(readDay("tag: walk", "2026-12-28")).toEqual({
      unknown: "tag: walk",
    });
    for (const date of ["2026-02-31", "2026-12", "2026"])
      expect(readDay(`date: ${date}`, "2026-12-28")).toEqual({
        unknown: `date: ${date}`,
      });
  });

  it("is written with a date only where the name has none", () => {
    expect(dayBlock()).toBe("```voice-daily\n```");
  });
});

describe("finding a block in a note", () => {
  const text = [
    "```js",
    "```voice-daily",
    "```",
    "~~~voice-daily",
    "~~~",
    "````md",
    "```voice-daily",
    "```",
    "````",
    "> ```voice-daily",
    "> ```",
    "```voice-daily",
    "```",
    "```voice-daily",
  ].join("\n");

  it("takes only whole blocks that stand by themselves", () => {
    expect(
      findBlocks(text, "voice-daily").map(({ from, to }) => [from, to]),
    ).toEqual([
      [3, 4],
      [11, 12],
    ]);
  });

  it("takes the one that begins where it was drawn, and no other", () => {
    expect(findBlock(text, "voice-daily", "", 11)?.from).toBe(11);
    expect(findBlock(text, "voice-daily", "", 9)).toBeNull();
    expect(findBlock(text, "voice-daily", "date: 2026-12-28", 11)).toBeNull();
  });

  it("is not confused by a fence on a list's own line", () => {
    const list = "- ```js\n  x\n  ```\n1. ~~~\n   ~~~\n\n```voice-daily\n```";
    expect(findBlocks(list, "voice-daily").map(({ from }) => from)).toEqual([
      6,
    ]);
  });

  it("takes no code within a line for a fence", () => {
    const text = "```x``` is inline\n\n```voice-daily\n```";
    expect(findBlocks(text, "voice-daily").map(({ from }) => from)).toEqual([
      2,
    ]);
  });

  it("leaves one in a list alone, whatever its indent", () => {
    for (const indent of [" ", "  ", "   ", "    "])
      expect(
        findBlocks(
          `- one
${indent}\`\`\`voice-daily
${indent}\`\`\`
`,
          "voice-daily",
        ),
      ).toEqual([]);
  });

  it("gives a block lines of its own", () => {
    expect(onOwnLines("", "X", "")).toBe("X");
    expect(onOwnLines("before", "X", " after")).toBe("\n\nX\n\n");
  });
});
