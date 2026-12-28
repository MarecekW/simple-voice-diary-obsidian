// What the commands, the menus and the keys do to a note. Everything that can fail says so and
// leaves the note as it was.
import { entriesOn, placeEntry } from "@repo/core";
import {
  ButtonComponent,
  Modal,
  normalizePath,
  Notice,
  type Editor,
  type MarkdownFileInfo,
  type TFile,
} from "obsidian";

import {
  copiedText,
  DAY_BLOCK,
  dayBlock,
  listBlock,
  findBlocks,
  NOTE_BLOCK,
  noteBlock,
  onOwnLines,
  readDay,
  readNote,
  recordingName,
  type DayAsked,
} from "./blocks";
import type { CardSource } from "./card";
import { copyOf } from "./copies";
import type { Problem } from "./diary";
import type { Entry } from "./list";
import type VoiceDiaryPlugin from "./main";
import {
  changeBlock,
  hasBlock,
  pathOf,
  placeAt,
  type Change,
  type Place,
} from "./note-edits";
import { Picker } from "./picker";
import { fetchRecording, whyNot } from "./recording";
import { dayText, t } from "./texts";
import type { Told } from "./told";

type Reason = Problem | "notReady" | "processing" | "broken" | "gone" | "vault";
const WAITING = {
  awaiting_upload: "notReady",
  processing: "processing",
  failed: "broken",
} as const;
/** A recording now in the vault, and the text that shows it. */
type Copied = { file: TFile; isNew: boolean; text: string };
const say = (text: string): void => {
  new Notice(text, 8000);
};

/** Holds the screen while a recording is copied, so that the note cannot change under it. */
class Copying extends Modal {
  // Not `isOpen`: Obsidian keeps one of its own there, and would take the window for open already.
  private isCancelled = false;
  constructor(plugin: VoiceDiaryPlugin, entry: Entry) {
    super(plugin.app);
    this.modalEl.addClass("svd");
    this.setTitle(t("copy.title"));
    const { date, time } = placeEntry(entry, Date.now());
    this.contentEl.createDiv({
      cls: "svd-copying",
      text: entry.title ?? `${dayText(date, plugin.today())}, ${time}`,
    });
    this.bar = this.contentEl.createEl("progress", {
      cls: "svd-progress",
      attr: { max: "1" },
    });
    new ButtonComponent(
      this.contentEl.createDiv({ cls: "modal-button-container" }),
    )
      .setButtonText(t("copy.cancel"))
      .onClick(() => this.close());
  }
  private readonly bar: HTMLProgressElement;
  isWanted(): boolean {
    return !this.isCancelled;
  }
  part(part: number): void {
    this.bar.value = part;
  }
  // Not in `onClose`: on a phone that comes only after the window has slid away.
  override close(): void {
    this.isCancelled = true;
    super.close();
  }
}

export class Actions {
  constructor(private readonly plugin: VoiceDiaryPlugin) {}

  /** Whether there is a diary to choose from; says what to do when there is none. */
  private isReady(): boolean {
    if (this.plugin.diary.account !== null) return true;
    say(t("failed.signIn"));
    return false;
  }

  insert(editor: Editor, note: MarkdownFileInfo): void {
    if (!this.isReady()) return;
    const { plugin } = this;
    new Picker(plugin, (entry) => {
      if (plugin.preferences.recordings === "play") {
        this.putAtCursor(editor, noteBlock(entry, plugin.diary.tagsOf(entry)));
        return;
      }
      void this.copyToCursor(entry, editor, note);
    }).open();
  }

  private async copyToCursor(
    entry: Entry,
    editor: Editor,
    note: MarkdownFileInfo,
  ): Promise<void> {
    const { file } = note;
    const copied = await this.copy(entry, file?.path ?? "");
    if (copied === null) return;
    // The pane may show another note by now.
    if (file !== null && note.file === file && note.editor === editor)
      this.putAtCursor(editor, copied.text);
    else await this.undoCopy(copied, "failed.moved");
  }

  /** Without a date, even where the name says none: in a template it would stand in every note. */
  insertDay(editor: Editor): void {
    this.putAtCursor(editor, dayBlock());
  }

  insertList(editor: Editor): void {
    this.putAtCursor(editor, listBlock());
  }

  private putAtCursor(editor: Editor, block: string): void {
    const cursor = editor.getCursor("from");
    const to = editor.getCursor("to");
    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    // An indent before it would make the block's first line something else than its last.
    const from = before.trim() === "" ? { line: cursor.line, ch: 0 } : cursor;
    const after = editor.getLine(to.line).slice(to.ch);
    const text = onOwnLines(before, block, after);
    editor.replaceRange(text, from, to);
    // Under the block, never in it: there it would show its text instead of the card.
    const end = editor.posToOffset(from) + text.length;
    const under = editor.offsetToPos(end);
    if (under.line === editor.lastLine() && after.trim() === "")
      editor.replaceRange("\n", under, under);
    editor.setCursor({
      line: after.trim() === "" ? under.line + 1 : under.line,
      ch: 0,
    });
  }

  /** The block of ours the cursor stands in. */
  private blockAt(editor: Editor, file: TFile, language: string): Place | null {
    const { line } = editor.getCursor();
    const block = findBlocks(editor.getValue(), language).find(
      ({ from, to }) => from <= line && line <= to,
    );
    return block === undefined ? null : placeAt(file, language, block);
  }

  /** For the command: false when the cursor is in no voice note. */
  copyAtCursor(editor: Editor, file: TFile, isChecking: boolean): boolean {
    const place = this.blockAt(editor, file, NOTE_BLOCK);
    const id = place === null ? null : readNote(place.source).id;
    if (place === null || id === null) return false;
    if (isChecking) return true;
    if (this.isReady()) void this.copyById(id, place);
    return true;
  }
  private async copyById(id: string, place: Place): Promise<void> {
    const { diary } = this.plugin;
    // Only the server's answer of now can say that it is gone.
    if (diary.entry(id) === undefined) await diary.refreshNow();
    const entry = diary.entry(id);
    if (entry === undefined) this.failCopy(this.whyNotNow() ?? "gone");
    else await this.copyFromCard(entry, { place, ofMany: false });
  }

  /** Why the list on this device is not the server's of now; null when it is. */
  private whyNotNow(): Problem | null {
    const { diary } = this.plugin;
    return diary.problem ?? (diary.signedIn ? null : "signedOut");
  }

  async copyFromCard(
    entry: Entry,
    { place, ofMany }: Pick<CardSource, "place" | "ofMany">,
  ): Promise<boolean> {
    // Asked before anything is fetched: a file nothing points to would travel with the vault.
    if (!(await hasBlock(this.plugin.app, place))) {
      say(t("failed.block"));
      return false;
    }
    const copied = await this.copy(entry, pathOf(place));
    if (copied === null) return false;
    const { text } = copied;
    // A block of many goes on showing them; the copy stands under it.
    const isDone = await this.tryChange(place, (block) =>
      ofMany ? `${block}\n\n${text}` : text,
    );
    if (!isDone) await this.undoCopy(copied, "failed.block");
    return isDone;
  }

  private async undoCopy(
    { file, isNew }: Copied,
    why: "failed.block" | "failed.moved",
  ): Promise<void> {
    // One that was there before is not ours to take away.
    if (!isNew || (await this.takeBack(file))) say(t(why));
  }
  private async takeBack(file: TFile): Promise<boolean> {
    try {
      await this.plugin.app.fileManager.trashFile(file);
      return true;
    } catch (error) {
      console.error("Simple Voice Diary: the copy cannot be removed", error);
      say(t("failed.left", { path: file.path }));
      return false;
    }
  }

  async refreshText(id: string, place: Place): Promise<void> {
    const { diary } = this.plugin;
    if (!this.isReady()) return;
    await diary.refreshNow();
    const why = this.whyNotNow();
    if (why !== null) {
      say(t("failed.refreshText", { reason: t(`reason.${why}`) }));
      return;
    }
    const entry = diary.entry(id);
    if (entry === undefined || entry.deletedAt !== null) {
      say(t("failed.gone"));
      return;
    }
    await this.change(place, () => noteBlock(entry, diary.tagsOf(entry)));
  }

  async addNoteText(note: string, place: Place): Promise<void> {
    await this.change(place, (block) => `${block}\n\n${note}`);
  }

  async remove(place: Place): Promise<void> {
    await this.change(place, () => "");
  }

  /** The first day block of a note, or the one with the cursor in it. */
  dayPlace(text: string, file: TFile, line: number): Place | null {
    const blocks = findBlocks(text, DAY_BLOCK);
    const block =
      blocks.find(({ from, to }) => from <= line && line <= to) ?? blocks[0];
    return block === undefined ? null : placeAt(file, DAY_BLOCK, block);
  }

  /** What a day block says that does not know its day. */
  whyNoDay(asked: Exclude<DayAsked, { date: string }>, path: string): Told {
    const today = this.plugin.today();
    if ("unknown" in asked)
      return {
        text: t("day.unknown", { line: asked.unknown }),
        more: t("day.unknown.more", { today }),
      };
    return this.plugin.dayNames.isTemplate(path)
      ? { text: t("day.template") }
      : { text: t("day.missing"), more: t("day.missing.more", { today }) };
  }

  async saveSnapshot(place: Place): Promise<void> {
    const { diary, dayNames } = this.plugin;
    const asked = readDay(place.source, dayNames.dayOf(pathOf(place)));
    if (!("date" in asked)) {
      say(this.whyNoDay(asked, pathOf(place)).text);
      return;
    }
    if (!this.isReady()) return;
    await diary.refreshNow();
    const why = this.whyNotNow();
    if (why !== null) {
      say(t("failed.snapshot", { reason: t(`reason.${why}`) }));
      return;
    }
    const found = entriesOn(diary.entries, asked.date, Date.now());
    const blocks = found.flatMap(({ entry: { id } }) => {
      const entry = diary.entry(id);
      return entry === undefined ? [] : [noteBlock(entry, diary.tagsOf(entry))];
    });
    if (blocks.length === 0) {
      say(t("failed.emptyDay"));
      return;
    }
    await this.change(place, () => blocks.join("\n\n"));
  }

  async refresh(): Promise<void> {
    if (!this.isReady()) return;
    const { diary } = this.plugin;
    await diary.refreshNow();
    const why = this.whyNotNow();
    // Asked from the palette there is nothing else to see it by.
    if (why === null) new Notice(t("refreshed"), 3000);
    else say(t("failed.refresh", { reason: t(`reason.${why}`) }));
  }

  async signOut(): Promise<void> {
    const { diary, device } = this.plugin;
    if (!(await diary.signOut()))
      say(t("failed.signOut", { name: device.deviceName }));
  }

  private async change(place: Place, change: Change): Promise<void> {
    if (!(await this.tryChange(place, change))) say(t("failed.block"));
  }
  private async tryChange(place: Place, change: Change): Promise<boolean> {
    try {
      return await changeBlock(this.plugin.app, place, change);
    } catch (error) {
      // The note was deleted meanwhile, or cannot be written.
      console.error("Simple Voice Diary: the note cannot be changed", error);
      return false;
    }
  }

  private failCopy(reason: Reason): void {
    say(t("failed.copy", { reason: t(`reason.${reason}`) }));
  }

  /** Puts the recording into the vault and gives the text for the note; null when it did not. */
  private async copy(entry: Entry, path: string): Promise<Copied | null> {
    const { diary } = this.plugin;
    const fail = (reason: Reason): null => {
      this.failCopy(reason);
      return null;
    };
    if (entry.audioStatus !== "ready") return fail(WAITING[entry.audioStatus]);
    const api = diary.api();
    const copying = new Copying(this.plugin, entry);
    copying.open();
    try {
      const there = await copyOf(this.plugin.app.vault, entry);
      if (!copying.isWanted()) return null;
      if (there !== null) return this.copied(entry, there, path, false);
      if (api === null) return fail("signedOut");
      const recording = await fetchRecording(
        api,
        entry.id,
        () => copying.isWanted(),
        (part) => copying.part(part),
      );
      if (recording === null) return null;
      if (!(recording instanceof Blob))
        return fail(whyNot(recording, diary, api));
      const bytes = await recording.arrayBuffer();
      if (!copying.isWanted()) return null;
      const file = await this.write(recordingName(entry), bytes, path);
      if (!copying.isWanted()) {
        await this.takeBack(file);
        return null;
      }
      return this.copied(entry, file, path, true);
    } catch (error) {
      console.error(
        "Simple Voice Diary: the recording cannot be written",
        error,
      );
      return fail("vault");
    } finally {
      copying.close();
    }
  }

  private copied(
    entry: Entry,
    file: TFile,
    path: string,
    isNew: boolean,
  ): Copied {
    const { app } = this.plugin;
    const link = app.fileManager.generateMarkdownLink(file, path);
    return {
      file,
      isNew,
      text: copiedText(entry, link.startsWith("!") ? link : `!${link}`),
    };
  }

  private async write(
    name: string,
    bytes: ArrayBuffer,
    path: string,
  ): Promise<TFile> {
    const { vault, fileManager } = this.plugin.app;
    const folder = this.plugin.preferences.folder
      .trim()
      .replace(/^\/+|\/+$/g, "");
    if (folder === "")
      return vault.createBinary(
        await fileManager.getAvailablePathForAttachment(name, path),
        bytes,
      );
    const inFolder = normalizePath(folder);
    if (vault.getFolderByPath(inFolder) === null)
      await vault.createFolder(inFolder);
    const dot = name.lastIndexOf(".");
    let free = normalizePath(`${inFolder}/${name}`);
    // A name already taken gets a number, as Obsidian gives its own attachments.
    for (let n = 1; await vault.adapter.exists(free); n += 1)
      free = normalizePath(
        `${inFolder}/${name.slice(0, dot)} ${n}${name.slice(dot)}`,
      );
    return vault.createBinary(free, bytes);
  }
}
