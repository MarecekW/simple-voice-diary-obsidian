import "fake-indexeddb/auto";
import { expect, it } from "vitest";

import { EMPTY_LIST } from "../src/list";
import { deviceLists } from "../src/list-store";
import { entry } from "./fakes";

it("keeps one list for each server and user", async () => {
  const list = { ...EMPTY_LIST, entries: new Map([["a", entry("a")]]) };
  expect(await deviceLists.read("one")).toBeUndefined();
  await deviceLists.write("one", list);
  await deviceLists.write("two", EMPTY_LIST);
  await deviceLists.remove("two");
  expect(await deviceLists.read("one")).toEqual(list);
  expect(await deviceLists.read("two")).toBeUndefined();
});
