// One voice note as a card. Built once and then only changed, so that every change can fade.
import { formatDuration, nameless } from "@repo/core";
import type { Menu } from "obsidian";
import { MarkdownRenderChild, setIcon } from "obsidian";

import type { SavedNote } from "./blocks";
import { cardView, type CardView } from "./card-view";
import type VoiceDiaryPlugin from "./main";
import { menuKey } from "./menu-key";
import type { Place } from "./note-edits";
import { Telling } from "./telling";
import { t } from "./texts";

const ICON: Record<CardView["key"], string> = {
  play: "play",
  pause: "pause",
  stop: "x",
  again: "rotate-cw",
  none: "play",
};
const KEY_LABEL = {
  play: "card.play",
  pause: "card.pause",
  stop: "card.stop",
  again: "card.again",
  none: "card.play",
} as const;

/** Text is set only when it differs: a screen reader says a live line again each time. */
export function put(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.setText(text);
}

let named = 0;

export type CardSource = {
  id: string | null;
  saved: SavedNote | null;
  /** The day whose cards show only their time; asked again when the note is renamed. */
  day: () => string | null;
  /** The block it was drawn from: its own, or one that shows many. */
  place: Place;
  ofMany: boolean;
};

export class Card extends MarkdownRenderChild {
  private readonly since = Date.now();
  private readonly name: HTMLElement;
  private readonly key: HTMLButtonElement;
  private readonly face: HTMLElement;
  private readonly title: HTMLElement;
  private readonly bars: HTMLElement;
  private readonly message: HTMLElement;
  private readonly when: HTMLElement;
  private readonly tags: HTMLElement;
  private readonly note: HTMLElement;
  private readonly now: HTMLElement;
  private readonly track: HTMLElement;
  private readonly range: HTMLInputElement;
  private readonly total: HTMLElement;
  private readonly speed: HTMLButtonElement;
  private icon = "";
  private pills = "";
  private isDragging = false;
  private readonly telling = new Telling(() => this.draw());

  constructor(
    parent: HTMLElement,
    private readonly plugin: VoiceDiaryPlugin,
    private readonly card: CardSource,
  ) {
    const root = parent.createDiv({
      cls: "svd svd-card",
      attr: { role: "group" },
    });
    super(root);
    // Not an aria-label: Obsidian shows those as a tooltip, over the whole card.
    this.name = root.createSpan({
      attr: { id: `svd-name-${++named}`, hidden: "" },
    });
    root.setAttribute("aria-labelledby", this.name.id);
    const head = root.createDiv({ cls: "svd-head" });
    this.key = head.createEl("button", {
      cls: "svd-key",
      attr: { type: "button" },
    });
    this.face = this.key.createSpan({ cls: "svd-face" });
    const middle = head.createDiv({ cls: "svd-middle" });
    this.title = middle.createDiv({ cls: "svd-title" });
    this.bars = middle.createDiv({
      cls: "svd-bars",
      attr: { role: "img", "aria-label": t("card.noTitle") },
    });
    for (const height of nameless(card.id ?? "")) {
      const bar = this.bars.createSpan();
      bar.setCssProps({ "--svd-height": String(height) });
    }
    const line = middle.createDiv({ cls: "svd-line" });
    this.message = line.createSpan({
      cls: "svd-message",
      attr: { role: "status" },
    });
    this.when = line.createSpan({ cls: "svd-when" });
    this.tags = line.createSpan({ cls: "svd-tags" });
    menuKey(this, head, t("card.more"), (menu) => this.fillMenu(menu));
    this.note = root.createDiv({ cls: "svd-note" });
    const foot = root.createDiv({ cls: "svd-foot" });
    this.now = foot.createSpan({ cls: "svd-now" });
    this.track = foot.createDiv({ cls: "svd-track" });
    this.range = this.track.createEl("input", {
      type: "range",
      attr: { min: "0", step: "1", "aria-label": t("card.position") },
    });
    this.total = foot.createSpan({ cls: "svd-total" });
    this.speed = foot.createEl("button", {
      cls: "svd-speed",
      attr: { type: "button" },
    });

    const { player } = plugin;
    this.registerDomEvent(this.key, "click", () => {
      if (card.id !== null && this.key.getAttribute("aria-disabled") !== "true")
        player.press(card.id);
    });
    this.registerDomEvent(this.speed, "click", () => player.nextSpeed());
    this.registerDomEvent(this.range, "input", () => {
      this.isDragging = true;
      this.drawPosition(Number(this.range.value), Number(this.range.max));
    });
    this.registerDomEvent(this.range, "change", () => {
      this.isDragging = false;
      if (card.id !== null) player.seek(card.id, Number(this.range.value));
    });
  }

  override onload(): void {
    this.register(this.plugin.diary.subscribe(() => this.draw()));
    this.register(this.plugin.player.subscribe(() => this.draw()));
    this.register(this.plugin.dayNames.subscribe(() => this.draw()));
    this.register(this.plugin.onScreen());
    this.registerEvent(this.plugin.app.vault.on("rename", () => this.draw()));
    this.draw();
  }

  view(): CardView {
    return cardView(this.plugin.diary, this.plugin.player, {
      ...this.card,
      day: this.card.day(),
      since: this.since,
      today: this.plugin.today(),
    });
  }

  private draw(): void {
    const view = this.view();
    const message = view.message ?? this.telling.text;
    const root = this.containerEl;
    put(
      this.name,
      t("card.group", { name: view.title ?? (view.when || t("card.noTitle")) }),
    );
    root.dataset.color = view.color ?? "";
    root.dataset.mark = view.mark ?? "";

    if (this.icon !== view.key) {
      this.icon = view.key;
      setIcon(this.face, ICON[view.key]);
      this.key.dataset.key = view.key;
      this.key.setAttribute("aria-label", t(KEY_LABEL[view.key]));
      // Not `disabled`: that would take the focus from someone going by keyboard.
      this.key.setAttribute("aria-disabled", String(view.key === "none"));
    }
    put(this.title, view.title ?? "");
    this.title.toggle(view.title !== null);
    this.bars.toggle(view.title === null);
    put(this.message, message ?? "");
    this.message.toggle(message !== null);
    put(this.when, view.when);
    this.when.toggle(message === null);
    this.tags.toggle(message === null);
    const pills = JSON.stringify(view.tags);
    if (this.pills !== pills) {
      this.pills = pills;
      this.tags.empty();
      for (const tag of view.tags)
        this.tags.createSpan({
          cls: "svd-pill",
          text: tag.displayName,
          attr: { "data-color": tag.color ?? "" },
        });
    }
    put(this.note, view.note);
    this.note.toggle(view.note !== "");

    const length = view.length ?? 0;
    this.range.disabled = !view.canSeek || view.length === null;
    if (!this.isDragging) {
      this.range.max = String(Math.max(1, Math.round(length)));
      this.range.value = String(Math.round(view.at));
      this.drawPosition(view.at, length);
    }
    put(this.total, view.length === null ? "" : formatDuration(length * 1000));
    const speed = `${this.plugin.player.speed}×`;
    put(this.speed, speed);
    this.speed.setAttribute("aria-label", t("card.speed", { speed }));
  }

  private drawPosition(at: number, length: number): void {
    // The seconds that have passed, not the nearest: it reads 0:00 until the first is over.
    const now = formatDuration(Math.floor(at) * 1000);
    put(this.now, now);
    this.track.setCssProps({
      "--svd-at": String(length === 0 ? 0 : Math.min(1, at / length)),
    });
    this.range.setAttribute(
      "aria-valuetext",
      t("card.positionValue", {
        at: now,
        length: formatDuration(length * 1000),
      }),
    );
  }

  private fillMenu(menu: Menu): void {
    const { plugin, card } = this;
    const { entry, note } = this.view();
    const has = entry !== undefined && entry.deletedAt === null;
    menu.addItem((item) =>
      item
        .setTitle(t("menu.copy"))
        .setIcon("folder-down")
        .setDisabled(!has || entry.audioStatus !== "ready")
        .onClick(() => {
          if (entry === undefined) return;
          void plugin.actions.copyFromCard(entry, card).then((isDone) => {
            // It stands under all of them, which may be out of sight.
            if (isDone && card.ofMany) this.telling.briefly(t("card.copied"));
          });
        }),
    );
    if (!card.ofMany) {
      menu.addItem((item) =>
        item
          .setTitle(t("menu.refresh"))
          .setIcon("refresh-cw")
          .setDisabled(card.id === null)
          .onClick(() => {
            if (card.id !== null)
              void this.telling.during(
                t("card.updating"),
                plugin.actions.refreshText(card.id, card.place),
              );
          }),
      );
      menu.addItem((item) =>
        item
          .setTitle(t("menu.addNote"))
          .setIcon("text")
          .setDisabled(note === "")
          .onClick(() => void plugin.actions.addNoteText(note, card.place)),
      );
      menu.addItem((item) =>
        item
          .setTitle(t("menu.remove"))
          .setIcon("trash-2")
          .setWarning(true)
          .onClick(() => void plugin.actions.remove(card.place)),
      );
    }
  }
}
