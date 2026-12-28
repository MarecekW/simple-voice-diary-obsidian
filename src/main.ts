import { localParts, deviceZone } from "@repo/core";
import { MarkdownView, Platform, Plugin, requestUrl } from "obsidian";

import { Actions } from "./actions";
import { DAY_BLOCK, LIST_BLOCK, NOTE_BLOCK, readNote } from "./blocks";
import { Card } from "./card";
import { Day } from "./day";
import { DayNames } from "./day-names";
import { Diary, type SignIn } from "./diary";
import { ListBlock } from "./list-block";
import { deviceLists } from "./list-store";
import { pathOf, placeOf } from "./note-edits";
import { Player } from "./player";
import { readPreferences, type Preferences } from "./preferences";
import { connect } from "./server";
import { SettingsPage } from "./settings";
import { t } from "./texts";

const SECRET = "simple-voice-diary-integration";
const MINUTE_MS = 60_000;
/** Opening a note and coming back to the window often happen together: one question does. */
const NEWS_AGAIN_MS = 5_000;

export default class VoiceDiaryPlugin extends Plugin {
  preferences: Preferences = readPreferences(null);
  diary!: Diary;
  player!: Player;
  readonly actions = new Actions(this);
  readonly dayNames = new DayNames(() =>
    this.app.vault.adapter.read(`${this.app.vault.configDir}/daily-notes.json`),
  );
  private blocksOnScreen = 0;
  private newsAt = 0;
  private nextNews: number | undefined;

  override async onload(): Promise<void> {
    this.preferences = readPreferences(await this.loadData());
    this.dayNames.choose(this.preferences.dayFormat);
    await this.dayNames.follow();
    const { secretStorage } = this.app;
    this.diary = new Diary({
      connect: (server, access) => connect(requestUrl, server, access),
      secret: {
        read: () => secretStorage.getSecret(SECRET) ?? "",
        write: (value) => secretStorage.setSecret(SECRET, value),
      },
      lists: deviceLists,
      now: () => Date.now(),
    });
    this.player = new Player(this.diary);
    this.player.setSpeed(this.preferences.speed);
    this.register(() => this.player.stop());
    this.register(() => window.clearTimeout(this.nextNews));
    // Whoever signs out, or in as someone else, takes their recording along.
    let shown = this.diary.accountKey;
    this.register(
      this.diary.subscribe(() => {
        if (this.diary.accountKey === shown) return;
        shown = this.diary.accountKey;
        this.player.stop();
      }),
    );
    // A phone may be able to read its secrets only some time after the start.
    this.registerEvent(
      secretStorage.on("changed", () => {
        if (this.diary.account === null) void this.diary.start();
      }),
    );
    await this.diary.start();

    this.registerMarkdownCodeBlockProcessor(
      NOTE_BLOCK,
      (source, el, context) => {
        const saved = readNote(source);
        const place = placeOf(this.app, context, el, NOTE_BLOCK, source);
        const card = new Card(el, this, {
          id: saved.id,
          saved,
          day: () => this.dayNames.dayOf(pathOf(place)),
          place,
          ofMany: false,
        });
        context.addChild(card);
      },
    );
    this.registerMarkdownCodeBlockProcessor(
      DAY_BLOCK,
      (source, el, context) => {
        context.addChild(
          new Day(el, this, placeOf(this.app, context, el, DAY_BLOCK, source)),
        );
      },
    );
    this.registerMarkdownCodeBlockProcessor(
      LIST_BLOCK,
      (source, el, context) => {
        context.addChild(
          new ListBlock(
            el,
            this,
            placeOf(this.app, context, el, LIST_BLOCK, source),
          ),
        );
      },
    );
    this.addCommands();
    this.addSettingTab(new SettingsPage(this));

    this.app.workspace.onLayoutReady(this.askForNews);
    this.registerDomEvent(window, "focus", this.askForNews);
    this.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "visible") this.askForNews();
    });
    let minutes = 0;
    this.registerInterval(
      window.setInterval(() => {
        const { checkEvery } = this.preferences;
        minutes += 1;
        if (
          checkEvery > 0 &&
          minutes % checkEvery === 0 &&
          this.blocksOnScreen > 0 &&
          activeDocument.visibilityState === "visible"
        )
          this.askForNews();
      }, MINUTE_MS),
    );
  }

  private addCommands(): void {
    const { actions } = this;
    this.addCommand({
      id: "insert",
      name: t("command.insert"),
      editorCallback: (editor, note) => {
        if (note.file !== null) actions.insert(editor, note);
      },
    });
    this.addCommand({
      id: "insert-day",
      name: t("command.insertDay"),
      editorCallback: (editor) => {
        actions.insertDay(editor);
      },
    });
    this.addCommand({
      id: "insert-list",
      name: t("command.insertList"),
      editorCallback: (editor) => {
        actions.insertList(editor);
      },
    });
    this.addCommand({
      id: "save-snapshot",
      name: t("command.snapshot"),
      checkCallback: (isChecking) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view?.file == null) return false;
        const line =
          view.getMode() === "source" ? view.editor.getCursor().line : 0;
        const place = actions.dayPlace(view.getViewData(), view.file, line);
        if (place !== null && !isChecking) void actions.saveSnapshot(place);
        return place !== null;
      },
    });
    this.addCommand({
      id: "copy",
      name: t("command.copy"),
      editorCheckCallback: (isChecking, editor, { file }) =>
        file !== null && actions.copyAtCursor(editor, file, isChecking),
    });
    this.addCommand({
      id: "pause",
      name: t("command.pause"),
      checkCallback: (isChecking) => this.player.pressHeld(isChecking),
    });
    this.addCommand({
      id: "refresh",
      name: t("command.refresh"),
      callback: () => void actions.refresh(),
    });
  }

  /** The preferences came from another device, with the vault. */
  override async onExternalSettingsChange(): Promise<void> {
    const { speed } = this.preferences;
    this.preferences = readPreferences(await this.loadData());
    if (this.preferences.speed !== speed)
      this.player.setSpeed(this.preferences.speed);
    this.dayNames.choose(this.preferences.dayFormat);
  }

  async change(change: Partial<Preferences>): Promise<void> {
    this.preferences = { ...this.preferences, ...change };
    if (change.speed !== undefined) this.player.setSpeed(change.speed);
    if (change.dayFormat !== undefined) this.dayNames.choose(change.dayFormat);
    await this.saveData(this.preferences);
  }

  /** At once, or a little later when the server was asked just now: never not at all. */
  readonly askForNews = (): void => {
    if (this.nextNews !== undefined) return;
    const wait = Math.max(0, this.newsAt + NEWS_AGAIN_MS - Date.now());
    this.nextNews = window.setTimeout(() => {
      this.nextNews = undefined;
      this.newsAt = Date.now();
      void this.diary.refresh();
    }, wait);
  };

  /** A block of ours is shown; the answer is for when it goes. */
  onScreen(): () => void {
    this.blocksOnScreen += 1;
    this.askForNews();
    void this.dayNames.follow();
    return () => {
      this.blocksOnScreen -= 1;
    };
  }

  /** The day it is here. */
  today(): string {
    return localParts(Date.now(), deviceZone()).date;
  }

  /** How this device is named in the app's list of devices. */
  get device(): Pick<SignIn, "deviceName" | "platform"> {
    const named = (deviceName: string, platform: SignIn["platform"]) => ({
      deviceName: t("device.name", { device: deviceName }),
      platform,
    });
    if (Platform.isAndroidApp) return named("Android", "android");
    if (Platform.isIosApp)
      return Platform.isTablet ? named("iPad", "ios") : named("iPhone", "ios");
    if (Platform.isMacOS) return named("Mac", "macos");
    return Platform.isWin
      ? named("Windows", "windows")
      : named("Linux", "linux");
  }
}
