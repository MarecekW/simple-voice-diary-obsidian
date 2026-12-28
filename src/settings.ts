import { formatClock, isPlainHttp } from "@repo/core";
import {
  Platform,
  PluginSettingTab,
  type Setting,
  type SettingDefinitionItem,
  type SettingGroupItem,
} from "obsidian";

import { DAY_FORMATS, isWholeDay } from "./day-names";
import type { SignInProblem } from "./diary";
import { howToUse } from "./how-to-use";
import type VoiceDiaryPlugin from "./main";
import { CHECKS, SPEEDS, type Preferences } from "./preferences";
import { t } from "./texts";

export class SettingsPage extends PluginSettingTab {
  private readonly form = { username: "", password: "" };
  private address: string | null = null;
  private failure: SignInProblem | null = null;
  private isBusy = false;
  private hasOwnFormat = false;
  private stopListening: (() => void) | undefined;
  /** What the page was built for: it is built again only when that changes, never under a typing hand. */
  private built = "";

  constructor(private readonly voice: VoiceDiaryPlugin) {
    super(voice.app, voice);
    this.icon = "mic";
    // What was held back from a typing hand. The press that took the focus reaches its key first.
    this.containerEl.addEventListener("focusout", () =>
      window.setTimeout(() => {
        if (this.stopListening !== undefined) this.redraw();
      }, 300),
    );
  }

  private get shape(): string {
    const { diary } = this.voice;
    return JSON.stringify([
      diary.account,
      diary.signedIn,
      diary.problem,
      diary.askedAt,
      diary.isAsking,
      this.isBusy,
      this.failure,
      this.hasOwnFormat,
    ]);
  }
  private readonly redraw = (): void => {
    const { activeElement } = this.containerEl.doc;
    const isTyping =
      this.containerEl.contains(activeElement) &&
      activeElement?.matches("input[type=text]") === true;
    if (!isTyping && this.built !== this.shape) this.update();
  };

  override hide(): void {
    this.stopListening?.();
    this.stopListening = undefined;
    this.form.password = "";
    this.failure = null;
    this.hasOwnFormat = false;
    super.hide();
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    const { dayFormat } = this.voice.preferences;
    this.hasOwnFormat ||=
      dayFormat !== "" && !DAY_FORMATS.some((one) => one === dayFormat);
    this.built = this.shape;
    this.stopListening ??= this.voice.diary.subscribe(this.redraw);
    const { signedIn } = this.voice.diary;
    const guide: SettingDefinitionItem = {
      type: "group",
      heading: t("help"),
      items: howToUse(),
    };
    const settings: SettingDefinitionItem[] = [
      {
        type: "group",
        heading: t("settings.daily"),
        items: this.dailyNotes(),
      },
      {
        type: "group",
        heading: t("settings.recordings"),
        items: [
          {
            name: t("settings.recordings.choice"),
            desc: t("settings.recordings.note"),
            render: (setting) => this.drawChoice(setting),
          },
          {
            name: t("settings.folder"),
            control: {
              type: "folder",
              key: "folder",
              placeholder: t("settings.folder.placeholder"),
            },
          },
          {
            name: t("settings.speed"),
            desc: t("settings.speed.desc"),
            control: {
              type: "dropdown",
              key: "speed",
              options: Object.fromEntries(
                SPEEDS.map((speed) => [String(speed), `${speed}×`]),
              ),
            },
          },
        ],
      },
    ];
    return [
      {
        type: "group",
        heading: t("settings.server"),
        items: signedIn ? this.signedIn() : this.signedOut(),
      },
      // Read once or twice, and before the rest; the settings are come back to.
      ...(signedIn ? [...settings, guide] : [guide, ...settings]),
    ];
  }

  override getControlValue(key: string): unknown {
    const value = this.voice.preferences[key as keyof Preferences];
    return typeof value === "number" ? String(value) : value;
  }
  override async setControlValue(key: string, value: unknown): Promise<void> {
    await this.voice.change({
      [key]: key === "speed" || key === "checkEvery" ? Number(value) : value,
    });
  }

  private dailyNotes(): SettingGroupItem[] {
    const { voice } = this;
    const { dayNames } = voice;
    // Gives nothing back: a Setting has a `then`, and a promise that ends in one never ends.
    const say = (
      setting: Setting,
      key: "settings.daily.today" | "settings.daily.format.desc",
    ): void => {
      setting.setDesc(
        isWholeDay(dayNames.format)
          ? t(key, { name: dayNames.nameOf(voice.today()) })
          : t("settings.daily.notWhole"),
      );
    };
    return [
      {
        name: t("settings.daily.name"),
        render: (setting) => {
          if (!this.hasOwnFormat) {
            say(setting, "settings.daily.today");
            void dayNames
              .follow()
              .then(() => say(setting, "settings.daily.today"));
          }
          setting.addDropdown((list) => {
            list.addOption("", t("settings.daily.same"));
            for (const format of DAY_FORMATS)
              list.addOption(format, t(`settings.daily.${format}`));
            list
              .addOption("own", t("settings.daily.own"))
              .setValue(this.hasOwnFormat ? "own" : voice.preferences.dayFormat)
              .onChange((choice) => {
                this.hasOwnFormat = choice === "own";
                void voice
                  .change({
                    dayFormat: this.hasOwnFormat ? dayNames.format : choice,
                  })
                  .then(() => this.update());
              });
            list.selectEl.setAttribute("aria-label", t("settings.daily.name"));
          });
        },
      },
      ...(this.hasOwnFormat
        ? [
            {
              name: t("settings.daily.format"),
              render: (setting: Setting) => {
                say(setting, "settings.daily.format.desc");
                setting.addText((field) => {
                  field
                    .setValue(voice.preferences.dayFormat)
                    .onChange((dayFormat) => {
                      void voice
                        .change({ dayFormat })
                        .then(() => say(setting, "settings.daily.format.desc"));
                    });
                  field.inputEl.setAttribute(
                    "aria-label",
                    t("settings.daily.format"),
                  );
                });
              },
            },
          ]
        : []),
    ];
  }

  private signedIn(): SettingGroupItem[] {
    const { diary } = this.voice;
    const { server, name } = diary.account ?? { server: "", name: "" };
    const { problem, askedAt } = diary;
    return [
      {
        name: server.replace(/^https?:\/\//i, ""),
        desc: t("settings.signedIn", { name }),
        render: (setting) => {
          setting.addButton((button) =>
            button
              .setButtonText(t("settings.signOut"))
              .setDestructive()
              .onClick(() => {
                void this.voice.actions.signOut();
              }),
          );
        },
      },
      {
        name: diary.isAsking
          ? t("settings.asking")
          : problem !== null
            ? t("settings.problem")
            : t(askedAt === null ? "settings.notAsked" : "settings.upToDate"),
        desc:
          problem !== null
            ? t("failed.refresh", { reason: t(`reason.${problem}`) })
            : askedAt === null
              ? ""
              : t("settings.asked", { time: formatClock(askedAt).slice(0, 5) }),
        render: (setting) => {
          setting.addButton((button) =>
            button
              .setButtonText(t("settings.refresh"))
              .setDisabled(diary.isAsking)
              .onClick(() => void diary.refreshNow()),
          );
        },
      },
      {
        name: t("settings.check"),
        desc: t("settings.check.desc"),
        control: {
          type: "dropdown",
          key: "checkEvery",
          options: Object.fromEntries(
            CHECKS.map((every) => [
              String(every),
              t(`settings.check.${every}`),
            ]),
          ),
        },
      },
    ];
  }

  private signedOut(): SettingGroupItem[] {
    const { diary, preferences } = this.voice;
    const ended = diary.account !== null;
    const text = (
      setting: Setting,
      value: string,
      type: "text" | "password",
      onChange: (value: string) => void,
      example = "",
    ): void => {
      setting.addText((field) => {
        field
          .setPlaceholder(example)
          .setValue(value)
          .setDisabled(this.isBusy)
          .onChange(onChange);
        field.inputEl.type = type;
        field.inputEl.autocapitalize = "none";
        field.inputEl.spellcheck = false;
        field.inputEl.setAttribute("aria-label", setting.nameEl.textContent);
        field.inputEl.addEventListener("keydown", (event) => {
          if (event.key === "Enter") void this.signIn();
        });
      });
    };
    return [
      ...(ended
        ? [
            {
              name: t("settings.ended"),
              searchable: false,
              render: (setting: Setting) => {
                setting.addButton((button) =>
                  button
                    .setButtonText(t("settings.deleteList"))
                    .onClick(() => void this.voice.actions.signOut()),
                );
              },
            },
          ]
        : []),
      {
        name: t("settings.address"),
        desc: t("settings.address.desc"),
        render: (setting) => {
          this.address ??= diary.account?.server ?? preferences.server;
          const say = (address: string) =>
            setting.setDesc(
              t(
                isPlainHttp(address) && !Platform.isIosApp
                  ? "settings.address.plain"
                  : "settings.address.desc",
              ),
            );
          say(this.address);
          text(
            setting,
            this.address,
            "text",
            (value) => {
              this.address = value;
              say(value);
            },
            t("settings.address.example"),
          );
        },
      },
      {
        name: t("settings.username"),
        render: (setting) =>
          text(setting, this.form.username, "text", (value) => {
            this.form.username = value;
          }),
      },
      {
        name: t("settings.password"),
        desc: t("settings.password.desc"),
        render: (setting) =>
          text(setting, this.form.password, "password", (value) => {
            this.form.password = value;
          }),
      },
      {
        name: this.failure === null ? "" : t(`signIn.failed.${this.failure}`),
        searchable: false,
        render: (setting) => {
          setting.nameEl.addClass("svd-failure");
          setting.nameEl.setAttribute("role", "alert");
          setting.addButton((button) =>
            button
              .setButtonText(
                t(this.isBusy ? "settings.signingIn" : "settings.signIn"),
              )
              .setCta()
              .setDisabled(this.isBusy)
              .onClick(() => void this.signIn()),
          );
        },
      },
    ];
  }

  private async signIn(): Promise<void> {
    if (this.isBusy) return;
    const { diary, device } = this.voice;
    this.isBusy = true;
    this.failure = null;
    this.update();
    try {
      this.failure = await diary.signIn({
        server: this.address ?? "",
        ...this.form,
        ...device,
      });
    } finally {
      this.isBusy = false;
      // Another address or a minute later it is needed again.
      if (this.failure === null || this.failure === "credentials")
        this.form.password = "";
      this.update();
    }
    if (this.failure === null) {
      const server = diary.account?.server ?? "";
      if (server !== "" && server !== this.voice.preferences.server)
        await this.voice.change({ server });
      this.address = null;
    }
    this.redraw();
  }

  /** The two ways a recording can come into a note, each with what it means. */
  private drawChoice(setting: Setting): void {
    setting.settingEl.addClass("svd", "svd-choice-setting");
    const group = setting.controlEl.createDiv({
      cls: "svd-choice",
      attr: { role: "radiogroup", "aria-label": t("settings.recordings") },
    });
    for (const way of ["play", "copy"] as const) {
      const label = group.createEl("label");
      const radio = label.createEl("input", { type: "radio", value: way });
      radio.name = "svd-recordings";
      radio.checked = this.voice.preferences.recordings === way;
      radio.addEventListener(
        "change",
        () => void this.voice.change({ recordings: way }),
      );
      label.createSpan({ cls: "svd-title", text: t(`settings.${way}`) });
      label.createSpan({
        cls: "svd-choice-desc",
        text: t(`settings.${way}.desc`),
      });
      if (way === "copy")
        label.createSpan({
          cls: "svd-choice-size",
          text: t("settings.copy.size"),
        });
    }
  }
}
