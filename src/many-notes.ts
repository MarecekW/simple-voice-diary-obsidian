// A block that shows many voice notes. It only shows them; the note keeps nothing of them.
import { formatDuration } from "@repo/core";
import { MarkdownRenderChild } from "obsidian";

import { Card, put } from "./card";
import type VoiceDiaryPlugin from "./main";
import type { Place } from "./note-edits";
import { Telling } from "./telling";
import { t } from "./texts";
import { ToldLine, type Told } from "./told";

export type Shown = {
  ids: readonly string[];
  /** The day they are all of: their cards then show only the time. */
  day: string | null;
  /** What to say when there are none. */
  none: Told;
};

export abstract class ManyNotes extends MarkdownRenderChild {
  protected readonly head: HTMLElement;
  private readonly count: HTMLElement;
  /** What is said in place of cards, and what a block adds to it. */
  protected readonly saysBox: HTMLElement;
  private readonly says: ToldLine;
  private readonly rows: HTMLElement;
  private readonly cards = new Map<string, Card>();
  protected readonly telling = new Telling(() => this.draw());

  constructor(
    parent: HTMLElement,
    protected readonly plugin: VoiceDiaryPlugin,
    protected readonly place: Place,
  ) {
    const root = parent.createDiv({ cls: "svd svd-many" });
    super(root);
    this.head = root.createDiv({ cls: "svd-many-head" });
    this.count = this.head.createSpan({ attr: { role: "status" } });
    this.saysBox = root.createDiv({ cls: "svd-says" });
    this.says = new ToldLine(this, this.saysBox);
    this.rows = root.createDiv({ cls: "svd-rows" });
  }

  override onload(): void {
    this.register(this.plugin.diary.subscribe(() => this.draw()));
    this.register(this.plugin.onScreen());
    this.draw();
  }

  /** What the block shows, or why it cannot know. */
  protected abstract find(): Shown | Told;
  /** Those of the found that have a card now. */
  protected shown(ids: readonly string[]): readonly string[] {
    return ids;
  }

  protected hasCard(id: string): boolean {
    return this.cards.has(id);
  }

  protected draw(): void {
    const found = this.find();
    if ("text" in found) {
      this.drawCards(this.shown([]), null);
      this.head.hide();
      this.saysBox.show();
      this.says.say(found);
      return;
    }
    const { diary } = this.plugin;
    const { ids } = found;
    this.drawCards(this.shown(ids), found.day);

    this.head.toggle(ids.length > 0);
    const length = formatDuration(
      ids.reduce((sum, id) => sum + (diary.entry(id)?.audioDurationMs ?? 0), 0),
    );
    const says = this.saysOf(found);
    // Beside the cards it takes the count's place: they do not move when a connection goes.
    put(
      this.count,
      this.telling.text ??
        says?.text ??
        (ids.length === 1
          ? t("many.count.one", { length })
          : t("many.count.other", { count: ids.length, length })),
    );
    if (ids.length === 0 && says !== null) this.says.say(says);
    this.saysBox.toggle(ids.length === 0);
  }

  private saysOf({ ids, none }: Shown): Told | null {
    const { diary } = this.plugin;
    if (!diary.signedIn)
      return diary.hasList
        ? { text: t("many.signedOut"), more: t("many.signedOut.more") }
        : { text: t("many.signIn") };
    if (diary.problem === "outdated") return { text: t("many.outdated") };
    if (diary.problem === "password")
      return { text: t("many.password"), more: t("many.password.more") };
    if (diary.problem !== null && !diary.hasList)
      return { text: t("many.noList"), more: t("many.noList.more") };
    if (diary.problem !== null)
      return ids.length === 0
        ? { text: none.text, more: t("many.offline") }
        : { text: t("many.offline") };
    if (!diary.hasList) return { text: t("many.loading") };
    return ids.length === 0 ? none : null;
  }

  /** Puts the cards in the block's order; one that stays is left alone, so it keeps playing. */
  private drawCards(ids: readonly string[], day: string | null): void {
    for (const [id, card] of this.cards)
      if (!ids.includes(id)) {
        this.removeChild(card);
        card.containerEl.remove();
        this.cards.delete(id);
      }
    ids.forEach((id, i) => {
      let card = this.cards.get(id);
      if (card === undefined) {
        card = new Card(this.rows, this.plugin, {
          id,
          saved: null,
          day: () => day,
          place: this.place,
          ofMany: true,
        });
        this.cards.set(id, card);
        this.addChild(card);
      }
      const there = this.rows.children[i];
      if (there !== card.containerEl)
        this.rows.insertBefore(card.containerEl, there ?? null);
    });
  }
}
