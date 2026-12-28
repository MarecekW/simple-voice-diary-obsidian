import { describe, expect, it } from "vitest";

import { readList, type ListAsked } from "../src/blocks";
import { listed } from "../src/listed";
import { entry } from "./fakes";

const at = (id: string, day: string, change = {}) =>
  entry(id, {
    pinnedAt: `${day}T10:00:00.000Z`,
    recordedAt: `${day}T10:00:00.000Z`,
    pinnedLocalDate: day,
    title: null,
    ...change,
  });
const TODAY = "2026-12-28";
const NOW = Date.parse(`${TODAY}T12:00:00.000Z`);
const ENTRIES = [
  at("old", "2025-06-01", { tags: ["music"], title: "Old song" }),
  at("november", "2026-11-30", { tags: ["music", "ideas"] }),
  at("seven", "2026-12-21", { note: "the river, then a long walk" }),
  at("six", "2026-12-22", { tags: ["#1", "Ideas".toLowerCase()] }),
  at("today", TODAY, { tags: ["music"] }),
  at("trash", TODAY, { tags: ["music", "gone"], deletedAt: `${TODAY}T11:00Z` }),
  at("planned", "2027-01-05", { tags: ["music"] }),
];
const find = (source: string, now = NOW, entries = ENTRIES) => {
  const found = listed(entries, readList(source) as ListAsked, now, TODAY);
  return "noTag" in found ? found : found.map((placed) => placed.entry.id);
};

describe("what a list block shows", () => {
  it.each([
    ["tag: music", ["planned", "today", "november", "old"]],
    ["Tag: #Music", ["planned", "today", "november", "old"]],
    ["tag: #1", ["six"]],
    ["tag: music\ntag: ideas", ["november"]],
    ["tag: music\nlast: 7 days", ["today"]],
    ["last: 7 days", ["today", "six"]],
    ["last: 1 week", ["today", "six"]],
    ["last: 2 hours", ["today"]],
    ["last: 1 hour", []],
    ["last: 121 hours", ["today"]],
    ["last: 146 hours", ["today", "six"]],
    ["LAST: 1 Month", ["today", "six", "seven", "november"]],
    ["date: 2026-12", ["today", "six", "seven"]],
    ["date: 2025", ["old"]],
    ["date: 2026-12-21", ["seven"]],
    ["from: 2026-12-22", ["planned", "today", "six"]],
    ["to: 2026-11", ["november", "old"]],
    ["from: 2026-11\nto: 2026", ["today", "six", "seven", "november"]],
    ['search: "river walk"', ["seven"]],
    ["search: „river“", ["seven"]],
    ["search: song\nsearch: old", ["old"]],
    ["search: nothing", []],
  ])("%s", (source, ids) => {
    expect(find(source)).toEqual(ids);
  });

  it("names a tag that no voice note has, one in the trash included", () => {
    expect(find("tag: music, ideas")).toEqual({ noTag: "music, ideas" });
    expect(find("tag: gone")).toEqual({ noTag: "gone" });
  });

  it("has one just made where it is tomorrow already", () => {
    const east = entry("east", {
      pinnedAt: "2026-12-28T11:59:00.000Z",
      pinnedTz: "Pacific/Auckland",
      pinnedLocalDate: "2026-12-29",
    });
    expect(find("last: 1 day", NOW, [east])).toEqual(["east"]);
  });
});

describe("a list block that is not clear", () => {
  it.each([
    ["", "empty"],
    [" \n ", "empty"],
    ["music", "unknown"],
    ["tag:", "unknown"],
    ["tag: #", "unknown"],
    ["search:", "unknown"],
    ['search: ""', "unknown"],
    ["date: 2026-13", "unknown"],
    ["date: 2026-02-30", "unknown"],
    ["date: today", "unknown"],
    ["last: 0 days", "unknown"],
    ["last: 9999 years", "unknown"],
    ["last: week", "unknown"],
    ["color: red", "unknown"],
    ["date: 2026-12-01\ndate: 2026-12-02", "twice"],
    ["last: 1 day\nlast: 2 days", "twice"],
    ["from: 2026-12\nto: 2026-11-30", "backwards"],
  ])("%j is %s", (source, why) => {
    expect(readList(source)).toMatchObject({ why });
  });
});
