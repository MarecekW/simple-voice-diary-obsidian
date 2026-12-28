// What stands in a note: writing our blocks, reading them back, and finding them in its text.
import {
  audioFileBase,
  formatDuration,
  localParts,
  normalizeTagName,
} from "@repo/core";

import type { Entry, Tag } from "./list";

export const NOTE_BLOCK = "voice-note";
export const DAY_BLOCK = "voice-daily";
export const LIST_BLOCK = "voice-list";

const DOT = " · ";
const INDENT = "    ";
const ID = /^id:\s*([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\s*$/i;

/** A note's lines without their endings, of which Windows has two characters. */
export const linesOf = (text: string): string[] => text.split(/\r?\n/);
/** A lone return as well: an editor ends a line there, and it could end the block it stands in. */
const ANY_BREAK = /\r\n?|\n/;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

const whenOf = (entry: Entry): string => {
  const { date, time } = localParts(entry.pinnedAt, entry.pinnedTz);
  return `${date} ${time}`;
};

/** An entry as the text of a block: its id, and a copy of the rest for the vault's own search. */
export function noteSource(entry: Entry, tags: readonly Tag[]): string {
  const summary = [
    whenOf(entry),
    ...(entry.audioDurationMs === null
      ? []
      : [formatDuration(entry.audioDurationMs)]),
    ...(entry.title === null ? [] : [oneLine(entry.title)]),
    ...(tags.length === 0
      ? []
      : [tags.map((tag) => oneLine(tag.displayName)).join(", ")]),
  ].join(DOT);
  // Indented, a line of backticks in it cannot end the block.
  const note = (entry.note ?? "")
    .trimEnd()
    .split(ANY_BREAK)
    .map((line) => (line.trim() === "" ? "" : INDENT + line));
  return [
    `id: ${oneLine(entry.id)}`,
    summary,
    ...(entry.note?.trim() ? note : []),
  ].join("\n");
}

const fenced = (language: string, source: string): string =>
  ["```" + language, ...(source === "" ? [] : [source]), "```"].join("\n");

/** The block of one entry. Its tags stay the diary's: in a code block Obsidian takes none. */
export const noteBlock = (entry: Entry, tags: readonly Tag[]): string =>
  fenced(NOTE_BLOCK, noteSource(entry, tags));

export const dayBlock = (): string => fenced(DAY_BLOCK, "");

/** Something to see at once, and to change. */
export const listBlock = (): string => fenced(LIST_BLOCK, "last: 7 days");

/** A recording kept in the vault: ordinary text around an ordinary attachment. */
export function copiedText(entry: Entry, embed: string): string {
  const when = whenOf(entry);
  return [
    entry.title === null ? when : `**${oneLine(entry.title)}**${DOT}${when}`,
    embed,
    ...(entry.note?.trim() ? [entry.note.trim()] : []),
  ].join("\n");
}

export const recordingName = (entry: Entry): string =>
  `${audioFileBase(entry)}.m4a`;

/** What a block says without the server. */
export type SavedNote = {
  id: string | null;
  when: string;
  length: string;
  /** Title and tags, as they stand. */
  name: string;
  note: string;
};

export function readNote(source: string): SavedNote {
  // In a list Obsidian gives the lines with the indent they have there.
  const raw = linesOf(source);
  const indent = /^\s*/.exec(raw.find((l) => l.trim() !== "") ?? "")?.[0] ?? "";
  const lines = raw.map((l) =>
    l.startsWith(indent) ? l.slice(indent.length) : l,
  );
  const at = lines.findIndex((line) => ID.test(line));
  const id = ID.exec(lines[at] ?? "")?.[1]?.toLowerCase() ?? null;
  const [summary = "", ...rest] = lines.filter((_, i) => i !== at);
  const [when = "", ...parts] = summary.split(DOT);
  const length = /^[\d:]+$/.test(parts[0] ?? "") ? (parts.shift() ?? "") : "";
  return {
    id,
    when: when.trim(),
    length,
    name: parts.join(DOT).trim(),
    note: rest
      .map((line) => line.replace(/^ {1,4}/, ""))
      .join("\n")
      .trim(),
  };
}

export function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const at = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(text);
}

export type DayAsked =
  { date: string } | { unknown: string } | { missing: true };

/** Which day a day block is about. A line it does not know is said, never passed over. */
export function readDay(source: string, inName: string | null): DayAsked {
  let date = inName;
  for (const line of linesOf(source).map((l) => l.trim())) {
    if (line === "") continue;
    const given = /^date:\s*(\S+)$/i.exec(line)?.[1];
    if (given === undefined || !isDate(given)) return { unknown: line };
    date = given;
  }
  return date === null ? { missing: true } : { date };
}

export type ListAsked = {
  /** As in the diary, perhaps with a # before it. Every one of them. */
  tags: string[];
  /** Each a day, a month or a year, written from the year on. */
  date?: string;
  from?: string;
  to?: string;
  last?: { count: number; unit: "hour" | "day" | "week" | "month" | "year" };
  search: string;
};
export type ListUnclear =
  { why: "empty" | "backwards" } | { why: "unknown" | "twice"; line: string };

const isPeriod = (text: string): boolean =>
  /^\d{4}(-\d{2}){0,2}$/.test(text) &&
  isDate(text + "-01-01".slice(text.length - 4));

/** What a list block asks for. A line that would find nothing by mistake is said. */
export function readList(source: string): ListAsked | ListUnclear {
  const asked: ListAsked = { tags: [], search: "" };
  const lines = linesOf(source)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (lines.length === 0) return { why: "empty" };
  for (const line of lines) {
    const [, name = "", value = ""] = /^(\w+):\s*(.+)$/.exec(line) ?? [];
    const key = name.toLowerCase();
    if (key === "tag" && !/^#*$/.test(value)) {
      asked.tags.push(normalizeTagName(value));
    } else if (key === "search" && /[^\s"“”„«»]/.test(value)) {
      // Words are looked for one by one; around them the marks would be looked for too.
      asked.search += ` ${value.replace(/["“”„«»]/g, " ")}`;
    } else if (key === "date" || key === "from" || key === "to") {
      if (!isPeriod(value)) return { why: "unknown", line };
      if (asked[key] !== undefined) return { why: "twice", line: `${key}:` };
      asked[key] = value;
    } else if (key === "last") {
      const [, count, unit] =
        /^([1-9]\d{0,2})\s*(hour|day|week|month|year)s?$/i.exec(value) ?? [];
      if (count === undefined || unit === undefined)
        return { why: "unknown", line };
      if (asked.last !== undefined) return { why: "twice", line: "last:" };
      asked.last = {
        count: Number(count),
        unit: unit.toLowerCase() as "day",
      };
    } else return { why: "unknown", line };
  }
  const { from, to } = asked;
  if (from !== undefined && to !== undefined) {
    const known = Math.min(from.length, to.length);
    if (from.slice(0, known) > to.slice(0, known)) return { why: "backwards" };
  }
  return asked;
}

/** A block in a note's text: its first and last line, and what is between them. */
export type Found = { from: number; to: number; source: string };

/** The blocks of one language that stand by themselves, not inside a quote or a list. */
export function findBlocks(text: string, language: string): Found[] {
  const lines = linesOf(text);
  const found: Found[] = [];
  for (let from = 0; from < lines.length; from += 1) {
    // A fence on a list's own line opens a block as well: missed, its end would look like a start.
    const [, before = "", fence = "", name = ""] =
      /^( {0,3}|\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)+)(`{3,}(?!.*`)|~{3,})\s*([^\s`]*)/.exec(
        lines[from] ?? "",
      ) ?? [];
    if (fence === "") continue;
    const indent = before.trim() === "" ? " {0,3}" : "\\s*";
    const end = new RegExp(
      `^${indent}${fence[0] ?? ""}{${fence.length},}\\s*$`,
    );
    let to = from + 1;
    while (to < lines.length && !end.test(lines[to] ?? "")) to += 1;
    // An indented one may belong to a list, which unindented text in its place would end.
    if (before === "" && name === language && to < lines.length)
      found.push({ from, to, source: lines.slice(from + 1, to).join("\n") });
    from = to;
  }
  return found;
}

/** The block drawn from `source` if it begins at `line`; the same text may stand elsewhere too. */
export function findBlock(
  text: string,
  language: string,
  source: string,
  line: number,
): Found | null {
  const block = findBlocks(text, language).find(({ from }) => from === line);
  return block?.source === linesOf(source).join("\n") ? block : null;
}

/** `block` with the line breaks it needs to stand on lines of its own between two texts. */
export function onOwnLines(
  before: string,
  block: string,
  after: string,
): string {
  return (
    (before.trim() === "" ? "" : "\n\n") +
    block +
    (after.trim() === "" ? "" : "\n\n")
  );
}
