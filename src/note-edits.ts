// Changing a block of ours in the user's note, only ever because they pressed something.
import {
  MarkdownView,
  type App,
  type Editor,
  type MarkdownPostProcessorContext,
  type TFile,
} from "obsidian";

import { findBlock, findBlocks, linesOf, type Found } from "./blocks";

/** Where a drawn block came from. */
export type Place = {
  /** The note itself, so that a renamed one is still found; null where there is none. */
  file: TFile | null;
  language: string;
  source: string;
  /** The block's first line as it is now; null where Obsidian does not say, as in a quote. */
  line: (text: string) => number | null;
};

export const pathOf = (place: Place): string => place.file?.path ?? "";

export const placeOf = (
  app: App,
  context: MarkdownPostProcessorContext,
  el: HTMLElement,
  language: string,
  source: string,
): Place => ({
  file: app.vault.getFileByPath(context.sourcePath),
  language,
  source,
  // Asked at the press: lines above may have come or gone since the block was drawn.
  line: () => context.getSectionInfo(el)?.lineStart ?? null,
});

/** Where a command found a block; unlike a drawn one it cannot be asked for its line again. */
export const placeAt = (
  file: TFile,
  language: string,
  block: Found,
): Place => ({
  file,
  language,
  source: block.source,
  line: (text) => {
    const alike = findBlocks(text, language).filter(
      ({ source }) => source === block.source,
    );
    const [only] = alike;
    return alike.length === 1 && only !== undefined ? only.from : block.from;
  },
});

/** What a block becomes. */
export type Change = (block: string) => string;

/** The lines a change takes; a block that goes takes the empty line after it along. */
export function editOf(
  lines: readonly string[],
  block: Pick<Found, "from" | "to">,
  change: Change,
): { from: number; to: number; text: string } {
  const next = lines[block.to + 1];
  const text = change(lines.slice(block.from, block.to + 1).join("\n"));
  const after = lines[block.to + 2];
  return text === "" && next?.trim() === "" && after !== undefined
    ? { from: block.from, to: block.to + 2, text: after }
    : { from: block.from, to: block.to, text };
}

const locate = (text: string, place: Place): Found | null => {
  const line = place.line(text);
  return line === null
    ? null
    : findBlock(text, place.language, place.source, line);
};

/** An editor that has the note open now; through it one undo brings everything back. */
function editorOf(app: App, file: TFile): Editor | null {
  for (const { view } of app.workspace.getLeavesOfType("markdown"))
    if (
      view instanceof MarkdownView &&
      view.file === file &&
      view.getMode() === "source"
    )
      return view.editor;
  return null;
}

/** Whether `changeBlock` would find the block now. */
export async function hasBlock(app: App, place: Place): Promise<boolean> {
  const { file } = place;
  if (file === null) return false;
  const text = editorOf(app, file)?.getValue() ?? (await app.vault.read(file));
  return locate(text, place) !== null;
}

/**
 * Puts what `change` makes of the block in its place. False, and nothing changed, when the note
 * no longer has the block where it is drawn.
 */
export async function changeBlock(
  app: App,
  place: Place,
  change: Change,
): Promise<boolean> {
  const { file } = place;
  if (file === null) return false;
  const editor = editorOf(app, file);
  if (editor !== null) {
    const text = editor.getValue();
    const block = locate(text, place);
    if (block === null) return false;
    const edit = editOf(linesOf(text), block, change);
    editor.replaceRange(
      edit.text,
      { line: edit.from, ch: 0 },
      { line: edit.to, ch: editor.getLine(edit.to).length },
    );
    return true;
  }

  let done = false;
  await app.vault.process(file, (text) => {
    const block = locate(text, place);
    done = block !== null;
    if (block === null) return text;
    const edit = editOf(linesOf(text), block, change);
    // The rest of the note keeps its line endings, whichever they are, and the block takes them.
    const lines = text.split("\n");
    const isWindows = lines[edit.from]?.endsWith("\r") === true;
    const isLast = edit.to === lines.length - 1;
    const put = edit.text.replaceAll("\n", isWindows ? "\r\n" : "\n");
    lines.splice(
      edit.from,
      edit.to - edit.from + 1,
      isWindows && !isLast ? `${put}\r` : put,
    );
    return lines.join("\n");
  });
  return done;
}
