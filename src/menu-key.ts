import { Menu, setIcon, type Component } from "obsidian";

/** Three dots that open a menu, and close it when pressed again. */
export function menuKey(
  owner: Component,
  parent: HTMLElement,
  label: string,
  fill: (menu: Menu) => void,
): void {
  const key = parent.createEl("button", {
    cls: "svd-more clickable-icon",
    attr: { type: "button", "aria-label": label, "aria-haspopup": "menu" },
  });
  setIcon(key, "ellipsis-vertical");
  let open: Menu | null = null;
  let wasOpen = false;
  // The menu closes on the press, before the click: the click must know it was open.
  owner.registerDomEvent(key, "pointerdown", () => {
    wasOpen = open !== null;
  });
  owner.registerDomEvent(key, "click", ({ detail }) => {
    // A press from the keyboard has no pointer before it.
    const isSecond = wasOpen && detail > 0;
    wasOpen = false;
    if (isSecond) {
      open?.hide();
      return;
    }
    const menu = new Menu();
    open = menu;
    menu.onHide(() => {
      if (open === menu) open = null;
    });
    fill(menu);
    // At the key and not at the pointer, which a press from the keyboard does not have.
    const { left: x, bottom: y, width } = key.getBoundingClientRect();
    menu.showAtPosition({ x, y, width, overlap: true, left: true }, key.doc);
  });
}
