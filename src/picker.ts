// Choosing an entry of the diary, by the diary's own search.
import {
  formatDuration,
  newestFirst,
  NO_SEARCH,
  placeEntry,
  searchEntries,
} from "@repo/core";
import { SuggestModal } from "obsidian";

import type { Entry, Tag } from "./list";
import { isAboutSignIn } from "./diary";
import type VoiceDiaryPlugin from "./main";
import { dayText, t } from "./texts";

/** An entry whose title also has its tags and its day in it, for the search to look through. */
type Sought = Entry & { of: Entry; found: Tag[] };
type Row = Sought & { opensDay: boolean };

export class Picker extends SuggestModal<Row> {
  private sought: Sought[] = [];
  private soughtByNumbers: Sought[] = [];
  private revision = "";
  private hasRows = false;
  private stopListening: (() => void) | undefined;

  constructor(
    private readonly plugin: VoiceDiaryPlugin,
    private readonly onChoose: (entry: Entry) => void,
  ) {
    super(plugin.app);
    this.modalEl.addClass("svd", "svd-picker");
    this.setPlaceholder(t("picker.placeholder"));
    this.setInstructions([
      { command: "↵", purpose: t("picker.insert") },
      { command: "esc", purpose: t("picker.close") },
    ]);
  }

  override onOpen(): void {
    this.read();
    void super.onOpen();
    this.stopListening = this.plugin.diary.subscribe(() => {
      // Drawn again for nothing, a row would go from under the finger, and the chosen one be lost.
      if (this.plugin.diary.revision === this.revision && this.hasRows) return;
      this.read();
      // The way the modal has to look for its suggestions again.
      this.inputEl.dispatchEvent(new Event("input"));
    });
    this.plugin.askForNews();
  }
  override onClose(): void {
    this.stopListening?.();
    super.onClose();
  }

  private read(): void {
    const { diary } = this.plugin;
    this.revision = diary.revision;
    const today = this.plugin.today();
    const entries = diary.entries
      .filter((entry) => entry.deletedAt === null)
      .map((entry) => placeEntry(entry, Date.now()))
      .sort(newestFirst)
      .flatMap(({ entry: { id } }) => diary.entry(id) ?? [])
      .map((entry) => ({ entry, found: diary.tagsOf(entry) }));
    const by = (day: (date: string) => string): Sought[] =>
      entries.map(({ entry, found }) => {
        const names = found.map((tag) => tag.displayName).join(" ");
        return {
          ...entry,
          title: `${entry.title ?? ""} ${names} ${day(entry.pinnedLocalDate)}`,
          of: entry,
          found,
        };
      });
    this.sought = by((date) => dayText(date, today));
    this.soughtByNumbers = by((date) => date);
  }

  private whyNone(): string {
    const { hasList, problem } = this.plugin.diary;
    if (problem === null) return t(hasList ? "picker.none" : "many.loading");
    if (hasList) return t("picker.none.old");
    return t(isAboutSignIn(problem) ? `many.${problem}` : "many.noList");
  }

  override getSuggestions(text: string): Row[] {
    // Apart, or the 26 of "26 December" would be found in every day of 2026.
    const isDate = /\d{4}|\d-\d/.test(text);
    const found = searchEntries(isDate ? this.soughtByNumbers : this.sought, {
      ...NO_SEARCH,
      text,
    }).slice(0, this.limit);
    this.hasRows = found.length > 0;
    this.emptyStateText = this.whyNone();
    return found.map((entry, i) => ({
      ...entry,
      opensDay: found[i - 1]?.pinnedLocalDate !== entry.pinnedLocalDate,
    }));
  }

  override renderSuggestion(row: Row, el: HTMLElement): void {
    const entry = row.of;
    const today = this.plugin.today();
    const { date, time } = placeEntry(entry, Date.now());
    if (row.opensDay)
      el.createDiv({
        cls: "svd-picker-day",
        text:
          date === today
            ? t("picker.today", { date: dayText(date, today, false) })
            : dayText(date, today),
      });
    const line = el.createDiv({ cls: "svd-picker-row" });
    line.createSpan({ cls: "svd-picker-time", text: time });
    const middle = line.createDiv({ cls: "svd-picker-middle" });
    middle.createDiv({
      cls: "svd-title",
      text: entry.title ?? t("card.noTitle"),
    });
    if (entry.note?.trim())
      middle.createDiv({ cls: "svd-picker-note", text: entry.note });
    const tags = line.createSpan({ cls: "svd-tags" });
    for (const tag of row.found)
      tags.createSpan({
        cls: "svd-pill",
        text: tag.displayName,
        attr: { "data-color": tag.color ?? "" },
      });
    line.createSpan({
      cls: "svd-picker-length",
      text:
        entry.audioDurationMs === null
          ? ""
          : formatDuration(entry.audioDurationMs),
    });
  }

  override onChooseSuggestion(row: Row): void {
    this.onChoose(row.of);
  }
}
