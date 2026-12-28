import { afterEach, describe, expect, it, vi } from "vitest";

import { DayNames, isWholeDay } from "../src/day-names";
import { moment } from "./obsidian";

// A language with its own digits, as Arabic has. Defining one also chooses it.
moment.defineLocale("own-digits", {
  preparse: (text: string) =>
    text.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))),
  postformat: (text: string) =>
    text.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩".charAt(Number(digit))),
});
moment.locale("en");
afterEach(() => void moment.locale("en"));

const names = (kept: string | null = null) =>
  new DayNames(() =>
    kept === null
      ? Promise.reject(new Error("no file"))
      : Promise.resolve(kept),
  );
const chosen = (format: string) => {
  const one = names();
  one.choose(format);
  return one;
};

describe("the day of a note", () => {
  it("is found in the chosen format", () => {
    expect(chosen("DD.MM.YYYY").dayOf("Daily/03.12.2026.md")).toBe(
      "2026-12-03",
    );
    expect(chosen("MM-DD-YYYY").dayOf("Daily/03-12-2026.md")).toBe(
      "2026-03-12",
    );
    expect(chosen("DD-MM-YYYY").dayOf("Daily/03-12-2026.md")).toBe(
      "2026-12-03",
    );
    expect(
      chosen("dddd, D MMMM YYYY").dayOf("Monday, 28 December 2026.md"),
    ).toBe("2026-12-28");
  });

  it("is found in a format that makes folders", () => {
    const one = chosen("YYYY/MM/DD");
    expect(one.dayOf("Daily/2026/12/28.md")).toBe("2026-12-28");
    expect(one.dayOf("28.md")).toBeNull();
  });

  it("is found where the digits are others", () => {
    moment.locale("own-digits");
    const name = names().nameOf("2026-12-28");
    expect(name).not.toBe("2026-12-28");
    expect(names().dayOf(`Daily/${name}.md`)).toBe("2026-12-28");
    expect(names().dayOf("Daily/2026-12-28.md")).toBe("2026-12-28");
  });

  it("is found in a format that is short for one with folders", () => {
    const one = chosen("L");
    expect(one.dayOf(`Daily/${one.nameOf("2026-12-28")}.md`)).toBe(
      "2026-12-28",
    );
  });

  it("is never guessed from a name in another format", () => {
    expect(chosen("DD.MM.YYYY").dayOf("12-28-2026.md")).toBeNull();
    expect(chosen("MM-DD-YYYY").dayOf("28-12-2026.md")).toBeNull();
    expect(chosen("DD.MM.YYYY").dayOf("31.02.2026.md")).toBeNull();
  });

  it("is found as 2026-12-28 anywhere in a name, whatever is chosen", () => {
    for (const one of [names(), chosen("DD.MM.YYYY"), chosen("MM-DD")]) {
      expect(one.dayOf("2025-01-01/Trip 2026-12-28 home.md")).toBe(
        "2026-12-28",
      );
      expect(one.dayOf("2026-99-99 or 2026-02-28.md")).toBe("2026-02-28");
      expect(one.dayOf("Ideas.md")).toBeNull();
    }
  });
});

describe("a format", () => {
  it("must name a whole day", () => {
    for (const good of [
      "YYYY-MM-DD",
      "DD.MM.YYYY",
      "D. MMMM YYYY",
      "[Day] YYYYMMDD",
    ])
      expect([good, isWholeDay(good)]).toEqual([good, true]);
    for (const bad of ["MM-DD", "YYYY-MM", "gggg-[W]ww", "[Daily]"])
      expect([bad, isWholeDay(bad)]).toEqual([bad, false]);
  });

  it("follows Obsidian's daily notes until one is chosen", async () => {
    const one = names('{"folder":"Daily","format":"DD.MM.YYYY"}');
    const told = vi.fn();
    one.subscribe(told);
    await one.follow();
    expect([one.format, one.nameOf("2026-12-28")]).toEqual([
      "DD.MM.YYYY",
      "28.12.2026",
    ]);
    await one.follow();
    expect(told).toHaveBeenCalledTimes(1);
    one.choose("MM-DD-YYYY");
    await one.follow();
    expect(one.format).toBe("MM-DD-YYYY");
    one.choose("");
    expect(one.format).toBe("DD.MM.YYYY");
  });

  it("is Obsidian's usual one when none is set, or the file is damaged", async () => {
    for (const kept of [null, "{}", '{"format":""}', "null", "{"]) {
      const one = names(kept);
      await one.follow();
      expect(one.format).toBe("YYYY-MM-DD");
    }
  });
});

describe("the template", () => {
  it("is the note that daily notes are made from", async () => {
    const one = names('{"template":"Templates/Daily"}');
    expect(one.isTemplate("Templates/Daily.md")).toBe(false);
    const told = vi.fn();
    one.subscribe(told);
    await one.follow();
    expect(told).toHaveBeenCalledTimes(1);
    expect(one.isTemplate("Templates/Daily.md")).toBe(true);
    expect(one.isTemplate("Daily.md")).toBe(false);
    expect(names().isTemplate("")).toBe(false);
  });
});
