// The day block: every voice note of the note's day.
import { entriesOn } from "@repo/core";

import { readDay } from "./blocks";
import type VoiceDiaryPlugin from "./main";
import { ManyNotes, type Shown } from "./many-notes";
import { menuKey } from "./menu-key";
import { pathOf, type Place } from "./note-edits";
import { t } from "./texts";
import type { Told } from "./told";

export class Day extends ManyNotes {
  constructor(parent: HTMLElement, plugin: VoiceDiaryPlugin, place: Place) {
    super(parent, plugin, place);
    let isSaving = false;
    menuKey(this, this.head, t("day.more"), (menu) =>
      menu.addItem((item) =>
        item
          .setTitle(t("menu.snapshot"))
          .setIcon("camera")
          .setDisabled(isSaving)
          .onClick(() => {
            isSaving = true;
            void this.telling
              .during(t("day.saving"), plugin.actions.saveSnapshot(place))
              .finally(() => {
                isSaving = false;
              });
          }),
      ),
    );
  }

  override onload(): void {
    super.onload();
    this.register(this.plugin.dayNames.subscribe(() => this.draw()));
    this.registerEvent(this.plugin.app.vault.on("rename", () => this.draw()));
  }

  protected override find(): Shown | Told {
    const { plugin, place } = this;
    const path = pathOf(place);
    const asked = readDay(place.source, plugin.dayNames.dayOf(path));
    if (!("date" in asked)) return plugin.actions.whyNoDay(asked, path);
    return {
      ids: entriesOn(plugin.diary.entries, asked.date, Date.now()).map(
        ({ entry }) => entry.id,
      ),
      day: asked.date,
      none: { text: t("day.none") },
    };
  }
}
