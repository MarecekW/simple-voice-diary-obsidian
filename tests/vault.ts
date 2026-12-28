import type { App, TFile } from "obsidian";

import { MarkdownView } from "./obsidian";

const asFile = (path: string, size = 0) =>
  ({
    path,
    extension: path.split(".").at(-1),
    stat: { size },
  }) as unknown as TFile;

/** An editor over one text, with what the plugin uses of Obsidian's. */
export function editorWith(text: string, cursor = { line: 0, ch: 0 }) {
  let lines = text.split("\n");
  type At = { line: number; ch: number };
  const offset = ({ line, ch }: At): number =>
    lines.slice(0, line).reduce((sum, l) => sum + l.length + 1, 0) + ch;
  return {
    getValue: () => lines.join("\n"),
    getLine: (n: number) => lines[n] ?? "",
    lastLine: () => lines.length - 1,
    getCursor: () => cursor,
    setCursor: (at: At) => {
      cursor = at;
    },
    posToOffset: offset,
    offsetToPos: (at: number): At => {
      const before = lines.join("\n").slice(0, at).split("\n");
      return { line: before.length - 1, ch: before.at(-1)?.length ?? 0 };
    },
    replaceRange: (put: string, from: At, to: At = from) => {
      const all = lines.join("\n");
      lines = (all.slice(0, offset(from)) + put + all.slice(offset(to))).split(
        "\n",
      );
    },
  };
}

/** A vault with these notes; those in `open` are in an editor. */
export function vaultWith(notes: Record<string, string>, open: string[] = []) {
  const files = new Map(Object.keys(notes).map((path) => [path, asFile(path)]));
  const binaries = new Map<string, ArrayBuffer>();
  const texts = new Map(Object.entries(notes));
  const file = (path: string): TFile => {
    const found = files.get(path);
    if (found === undefined) throw new Error(`no ${path}`);
    return found;
  };
  const views = open.map(
    (path) => new MarkdownView(file(path), editorWith(texts.get(path) ?? "")),
  );
  const app = {
    workspace: { getLeavesOfType: () => views.map((view) => ({ view })) },
    vault: {
      getFileByPath: (path: string) => files.get(path) ?? null,
      read: async ({ path }: TFile) => texts.get(path) ?? "",
      process: async ({ path }: TFile, change: (text: string) => string) => {
        texts.set(path, change(texts.get(path) ?? ""));
      },
      createBinary: async (path: string, bytes: ArrayBuffer) => {
        files.set(path, asFile(path, bytes.byteLength));
        binaries.set(path, bytes);
        return file(path);
      },
      getFiles: () => [...files.values()],
      readBinary: async ({ path }: TFile) => {
        const bytes = binaries.get(path);
        if (bytes === undefined) throw new Error(`no ${path}`);
        return bytes;
      },
    },
    fileManager: {
      getAvailablePathForAttachment: async (name: string) => name,
      generateMarkdownLink: ({ path }: TFile) => `![[${path}]]`,
      trashFile: async ({ path }: TFile) => void files.delete(path),
    },
  };
  return {
    app: app as unknown as App,
    file,
    views,
    has: (path: string) => files.has(path),
    text: (path: string) => texts.get(path),
    recordings: () => [...files.keys()].filter((path) => path.endsWith(".m4a")),
  };
}
