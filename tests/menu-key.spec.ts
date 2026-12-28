import type { Component } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";

import { menuKey } from "../src/menu-key";
import { Menu } from "./obsidian";

/** The key, and a press as a browser sends it; Obsidian hides an open menu at the mousedown. */
function key() {
  const on: Record<string, (event: { detail: number }) => void> = {};
  const owner = {
    registerDomEvent: (_: unknown, type: string, then: () => void) => {
      on[type] = then;
    },
  } as unknown as Component;
  const button = {
    getBoundingClientRect: () => ({ left: 0, bottom: 0, width: 9 }),
  };
  const fill = vi.fn();
  menuKey(
    owner,
    { createEl: () => button } as unknown as HTMLElement,
    "More",
    fill,
  );
  const press = (): void => {
    on.pointerdown?.({ detail: 0 });
    Menu.open?.hide();
    on.click?.({ detail: 1 });
  };
  return { on, press, fill };
}
beforeEach(() => {
  Menu.open = null;
});

it("opens the menu, and a second press closes it", () => {
  const { press, fill } = key();
  press();
  expect(Menu.open).not.toBeNull();
  press();
  expect(Menu.open).toBeNull();
  press();
  expect(Menu.open).not.toBeNull();
  expect(fill).toHaveBeenCalledTimes(2);
});

it("opens it again after a press elsewhere closed it", () => {
  const { press } = key();
  press();
  Menu.open?.hide();
  press();
  expect(Menu.open).not.toBeNull();
});

it("opens from the keyboard after a press that was dragged away", () => {
  const { on, press } = key();
  press();
  on.pointerdown?.({ detail: 0 });
  Menu.open?.hide();
  on.click?.({ detail: 0 });
  expect(Menu.open).not.toBeNull();
});
