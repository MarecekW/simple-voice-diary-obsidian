import { describe, expect, it } from "vitest";

import { changeBlock, editOf, type Place } from "../src/note-edits";
import type { editorWith } from "./vault";
import { vaultWith } from "./vault";

const BLOCK = "```voice-note\nid: 1\n```";
const drawn = (file: Place["file"], line: number | null): Place => ({
  file,
  language: "voice-note",
  source: "id: 1",
  line: () => line,
});

describe("the lines a change takes", () => {
  it.each([
    ["Before\n\n```a\n```\n\nAfter\n", "", "Before\n\nAfter\n"],
    ["Before\n\n```a\n```\n\nAfter\n", "new", "Before\n\nnew\n\nAfter\n"],
    ["Before\n```a\n```\nAfter", "", "Before\n\nAfter"],
    ["```a\n```", "", ""],
    ["```a\n```\n", "", "\n"],
  ])("%j with %j", (text, to, expected) => {
    const lines = text.split("\n");
    const from = lines.indexOf("```a");
    const edit = editOf(lines, { from, to: from + 1 }, () => to);
    lines.splice(edit.from, edit.to - edit.from + 1, edit.text);
    expect(lines.join("\n")).toBe(expected);
  });
});

describe("changing a block", () => {
  it("changes the one that was pressed, of two alike", async () => {
    const two = `${BLOCK}\n\n${BLOCK}\n`;
    const v = vaultWith({ "a.md": two });
    expect(await changeBlock(v.app, drawn(v.file("a.md"), 4), () => "X")).toBe(
      true,
    );
    expect(v.text("a.md")).toBe(`${BLOCK}\n\nX\n`);
  });

  it.each([
    ["Obsidian does not say where it is, as in a quote", null],
    ["it is not where it was", 1],
  ])("changes nothing when %s", async (_, line) => {
    const v = vaultWith({ "a.md": BLOCK });
    expect(
      await changeBlock(v.app, drawn(v.file("a.md"), line), () => "X"),
    ).toBe(false);
    expect(v.text("a.md")).toBe(BLOCK);
  });

  it("asks for the line at the change, not before", async () => {
    const v = vaultWith({ "a.md": BLOCK });
    let line = 0;
    const place = { ...drawn(v.file("a.md"), 0), line: () => line };
    await v.app.vault.process(v.file("a.md"), (text) => `one\ntwo\n${text}`);
    line = 2;
    await changeBlock(v.app, place, () => "X");
    expect(v.text("a.md")).toBe("one\ntwo\nX");
  });

  it("goes through an open editor, and leaves the file to it", async () => {
    const v = vaultWith({ "a.md": BLOCK }, ["a.md"]);
    expect(await changeBlock(v.app, drawn(v.file("a.md"), 0), () => "X")).toBe(
      true,
    );
    expect(
      (v.views[0]?.editor as ReturnType<typeof editorWith>).getValue(),
    ).toBe("X");
    expect(v.text("a.md")).toBe(BLOCK);
  });

  it("keeps the line endings of Windows", async () => {
    const windows = `Before\n\n${BLOCK}\n\nAfter\n`.replaceAll("\n", "\r\n");
    const v = vaultWith({ "a.md": windows });
    await changeBlock(v.app, drawn(v.file("a.md"), 2), () => "X\nY");
    expect(v.text("a.md")).toBe("Before\r\n\r\nX\r\nY\r\n\r\nAfter\r\n");
    const last = vaultWith({
      "a.md": `Before\r\n${BLOCK.replaceAll("\n", "\r\n")}`,
    });
    await changeBlock(last.app, drawn(last.file("a.md"), 1), () => "X\nY");
    expect(last.text("a.md")).toBe("Before\r\nX\r\nY");
  });
});
