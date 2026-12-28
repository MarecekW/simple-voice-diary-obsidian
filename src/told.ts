// What a block says when it has no cards: one sentence, and what to do about it behind a key.
import { setIcon, setTooltip, type Component } from "obsidian";

import { put } from "./card";

export type Told = { text: string; more?: string };

export class ToldLine {
  private readonly text: HTMLElement;
  private readonly key: HTMLButtonElement;
  private readonly more: HTMLElement;

  constructor(owner: Component, parent: HTMLElement) {
    const line = parent.createDiv({ cls: "svd-told" });
    this.text = line.createSpan({ attr: { role: "status" } });
    this.key = line.createEl("button", {
      cls: "svd-info clickable-icon",
      attr: { type: "button" },
    });
    setIcon(this.key, "info");
    this.more = parent.createDiv({ cls: "svd-told-more" });
    this.open(false);
    // Under a pointer it is a tooltip already; a finger has none.
    owner.registerDomEvent(this.key, "click", () =>
      this.open(this.key.getAttribute("aria-expanded") !== "true"),
    );
  }

  say({ text, more = "" }: Told): void {
    put(this.text, text);
    this.key.toggle(more !== "");
    if (this.more.textContent === more) return;
    put(this.more, more);
    setTooltip(this.key, more);
    this.open(false);
  }

  private open(isOpen: boolean): void {
    this.key.setAttribute("aria-expanded", String(isOpen));
    this.more.toggle(isOpen);
  }
}
