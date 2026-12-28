// The guide in the settings, and the table of a list block's lines that an unclear block shows too.
import { Notice, setIcon, type Setting, type SettingGroupItem } from "obsidian";

import { dayBlock, listBlock } from "./blocks";
import { t, type TextKey } from "./texts";

const GUIDE =
  "https://github.com/MarecekW/simple-voice-diary-obsidian#-how-to-use-it";

/** What to write, as it is written, and what it finds. */
const LINES = [
  ["tag: music", "line.tag"],
  ["date: 2026-12", "line.date"],
  ["from: 2026-12-01", "line.from"],
  ["to: 2026-12-31", "line.to"],
  ["last: 30 days", "line.last"],
  ["search: garden", "line.search"],
] as const satisfies readonly (readonly [string, TextKey])[];

export function drawLines(parent: HTMLElement): void {
  const list = parent.createEl("dl", { cls: "svd-lines" });
  for (const [line, means] of LINES) {
    list.createEl("dt").createEl("code", { cls: "svd-code", text: line });
    list.createEl("dd", { text: t(means) });
  }
}

async function copy(button: HTMLButtonElement, block: string): Promise<void> {
  try {
    // On a computer the settings are a window of their own, and only the one in front may copy.
    await button.win.navigator.clipboard.writeText(`${block}\n`);
    button.setText(t("help.copied"));
    window.setTimeout(() => button.setText(t("help.copyBlock")), 2000);
  } catch (error) {
    console.error("Simple Voice Diary: the block cannot be copied", error);
    new Notice(t("failed.copyBlock"));
  }
}

const row = (
  key: "daily" | "list" | "one" | "snapshot" | "keys",
  icon: string,
  draw: (setting: Setting) => void,
): SettingGroupItem => ({
  name: t(`help.${key}`),
  desc: t(`help.${key}.desc`),
  render: (setting) => {
    setting.settingEl.addClass("svd-how");
    const mark = createSpan({ cls: "svd-how-icon" });
    setIcon(mark, icon);
    setting.nameEl.prepend(mark);
    draw(setting);
    // Obsidian draws a row again in the same element and empties only its own parts of it.
    return () => setting.settingEl.querySelector(".svd-how-under")?.remove();
  },
});

/** The block is seen before it is copied. */
function drawBlock(setting: Setting, block: string): HTMLElement {
  setting.addButton((button) =>
    button
      .setButtonText(t("help.copyBlock"))
      .setClass("svd-copy-block")
      .onClick(() => void copy(button.buttonEl, block)),
  );
  const under = setting.settingEl.createDiv({ cls: "svd-how-under" });
  under.createEl("pre", { cls: "svd-code", text: block });
  return under;
}

/** The name of a command or a menu's item, away from where the buttons are: here there is no note for it to change. */
const drawName = (setting: Setting, key: TextKey): void => {
  const under = setting.settingEl.createDiv({ cls: "svd-how-under" });
  under.createEl("code", { cls: "svd-code", text: t(key) });
};

export const howToUse = (): SettingGroupItem[] => [
  row("daily", "calendar-days", (setting) => {
    drawBlock(setting, dayBlock());
  }),
  row("list", "layout-list", (setting) => {
    drawLines(drawBlock(setting, listBlock()));
  }),
  row("one", "mic", (setting) => drawName(setting, "command.insert")),
  row("snapshot", "camera", (setting) => drawName(setting, "menu.snapshot")),
  row("keys", "terminal", (setting) => {
    setting.addButton((button) =>
      button.setButtonText(t("help.guide")).onClick(() => {
        window.open(GUIDE);
      }),
    );
  }),
];
