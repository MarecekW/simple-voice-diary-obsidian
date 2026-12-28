import { moment } from "obsidian";

import { isDate } from "./blocks";

const ISO = "YYYY-MM-DD";

/** The ways to name a daily note that the settings offer by themselves. */
export const DAY_FORMATS = [ISO, "DD.MM.YYYY", "MM-DD-YYYY"] as const;

const nameIn = (format: string, day: string): string =>
  moment.utc(day, ISO, true).format(format);

function dayIn(name: string, format: string): string | null {
  const day = moment.utc(name, format, true);
  // In some languages the digits are others too.
  return day.isValid() ? day.locale("en").format(ISO) : null;
}

/**
 * Whether a name in this format says one day. Without the year it would be taken for this year's,
 * and a week's for the week's first: of two days in a row, one is not that.
 */
export const isWholeDay = (format: string): boolean =>
  ["2031-11-24", "2031-11-25"].every(
    (day) => dayIn(nameIn(format, day), format) === day,
  );

const withoutEnding = (path: string): string => path.replace(/\.md$/i, "");

/** Which day a note is about, by its name. */
export class DayNames {
  private chosen = "";
  private followed: string = ISO;
  private template = "";
  private readonly listeners = new Set<() => void>();

  constructor(private readonly readDailyNotes: () => Promise<string>) {}

  get format(): string {
    return this.chosen === "" ? this.followed : this.chosen;
  }

  /** Empty: as Obsidian's daily notes are named. */
  choose(format: string): void {
    this.set(() => (this.chosen = format.trim()));
  }

  /** Obsidian does not tell when its own setting changes: asked whenever it may matter. */
  async follow(): Promise<void> {
    const kept = await this.kept();
    const text = (value: unknown): string =>
      typeof value === "string" ? value.trim() : "";
    this.set(() => {
      this.followed = text(kept.format) || ISO;
      this.template = withoutEnding(text(kept.template)).replace(/^\/+/, "");
    });
  }

  private async kept(): Promise<{ format?: unknown; template?: unknown }> {
    try {
      return (JSON.parse(await this.readDailyNotes()) ?? {}) as object;
    } catch {
      // Never set by the user: there is no file.
      return {};
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  nameOf(day: string): string {
    return nameIn(this.format, day);
  }

  /** The whole name in the format, or else the first day written as 2026-12-28 in it. */
  dayOf(path: string): string | null {
    const parts = withoutEnding(path).split("/");
    const { format } = this;
    if (isWholeDay(format)) {
      // A format may name folders too.
      const depth = nameIn(format, "2031-11-24").split("/").length;
      const day = dayIn(parts.slice(-depth).join("/"), format);
      if (day !== null) return day;
    }
    const written = parts.at(-1)?.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
    return written.find(isDate) ?? null;
  }

  /** Whether the note is what Obsidian makes new daily notes from: it is about no day itself. */
  isTemplate(path: string): boolean {
    return this.template !== "" && withoutEnding(path) === this.template;
  }

  private set(change: () => void): void {
    const before = [this.format, this.template].join("\n");
    change();
    if ([this.format, this.template].join("\n") === before) return;
    for (const listener of [...this.listeners]) listener();
  }
}
