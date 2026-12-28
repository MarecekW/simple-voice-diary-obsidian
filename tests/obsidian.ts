// The package has only types. This is the little of Obsidian that the tested code touches.
export { default as moment } from "moment";

export class MarkdownView {
  mode = "source";
  constructor(
    public file: unknown,
    public editor: unknown,
  ) {}
  getMode(): string {
    return this.mode;
  }
}

export const notices: string[] = [];
export class Notice {
  constructor(readonly text: string) {
    notices.push(text);
  }
}

const element = {
  addClass: () => undefined,
  createEl: () => ({ value: 0 }),
  createDiv: () => ({}),
};
export class Modal {
  /** The one that was opened last. */
  static open: Modal | null = null;
  modalEl = element;
  contentEl = element;
  setTitle(): this {
    return this;
  }
  // As in Obsidian, which does not say so in its types.
  isOpen = false;
  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    Modal.open = this;
  }
  /** A phone lets the window slide away first. */
  static closesLate = false;
  close(): void {
    if (Modal.closesLate) setTimeout(() => this.onClose(), 50);
    else this.onClose();
  }
  onClose(): void {
    Modal.open = null;
  }
}
export class SuggestModal extends Modal {
  setPlaceholder(): this {
    return this;
  }
  setInstructions(): this {
    return this;
  }
}
export class ButtonComponent {
  setButtonText(): this {
    return this;
  }
  onClick(): this {
    return this;
  }
}
export const normalizePath = (path: string): string => path;
export const setIcon = (): void => undefined;
export class Menu {
  static open: Menu | null = null;
  private hidden: () => void = () => undefined;
  onHide(hidden: () => void): void {
    this.hidden = hidden;
  }
  showAtPosition(): void {
    Menu.open = this;
  }
  hide(): void {
    if (Menu.open !== this) return;
    Menu.open = null;
    this.hidden();
  }
}
