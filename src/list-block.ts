// The list block: every voice note with a tag, from a time or with some words in it.
import { readList, type ListAsked, type ListUnclear } from "./blocks";
import { drawLines } from "./how-to-use";
import { listed } from "./listed";
import type VoiceDiaryPlugin from "./main";
import { ManyNotes, type Shown } from "./many-notes";
import type { Place } from "./note-edits";
import { t } from "./texts";
import type { Told } from "./told";

/** A tag may have hundreds, and each card follows the player. */
const MORE = 20;

export class ListBlock extends ManyNotes {
  private readonly asked: ListAsked | ListUnclear;
  private readonly more: HTMLButtonElement;
  private limit = MORE;

  constructor(parent: HTMLElement, plugin: VoiceDiaryPlugin, place: Place) {
    super(parent, plugin, place);
    this.asked = readList(place.source);
    const { asked } = this;
    if ("why" in asked && (asked.why === "empty" || asked.why === "unknown"))
      drawLines(this.saysBox);
    this.more = this.containerEl.createEl("button", {
      cls: "svd-show-more",
      text: t("list.more"),
      attr: { type: "button" },
    });
    this.registerDomEvent(this.more, "click", () => {
      this.limit += MORE;
      this.draw();
    });
  }

  override onload(): void {
    super.onload();
    if ("why" in this.asked || this.asked.last === undefined) return;
    // Time alone takes voice notes out of it, but never one from under the player.
    this.registerInterval(
      window.setInterval(() => {
        const { id } = this.plugin.player.state;
        if (id === null || !this.hasCard(id)) this.draw();
      }, 60_000),
    );
  }

  protected override find(): Shown | Told {
    const { asked } = this;
    if ("why" in asked)
      return {
        text: t(`list.${asked.why}`, {
          line: "line" in asked ? asked.line : "",
        }),
        ...(asked.why === "twice" ? { more: t("list.twice.more") } : {}),
      };
    const { diary } = this.plugin;
    const found = listed(diary.entries, asked, Date.now(), this.plugin.today());
    return "noTag" in found
      ? {
          ids: [],
          day: null,
          none: {
            text: t("list.noTag", { tag: found.noTag }),
            more: t("list.noTag.more"),
          },
        }
      : {
          ids: found.map(({ entry }) => entry.id),
          day: null,
          none: { text: t("list.none") },
        };
  }

  /** One that plays keeps its card when newer ones push it down. */
  protected override shown(ids: readonly string[]): readonly string[] {
    this.more.toggle(ids.length > this.limit);
    const { id: held } = this.plugin.player.state;
    return ids.filter(
      (id, i) => i < this.limit || (id === held && this.hasCard(id)),
    );
  }
}
