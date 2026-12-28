// Which entries a list block shows.
import {
  newestFirst,
  NO_SEARCH,
  placeEntry,
  searchEntries,
  type PlacedEntry,
} from "@repo/core";
import { moment } from "obsidian";

import type { ListAsked } from "./blocks";
import type { Entry } from "./list";

/** The tag as it is in the diary, where a name may itself begin with a #; null when there is none. */
function known(tag: string, entries: readonly Entry[]): string | null {
  const has = (name: string): boolean =>
    entries.some(
      (entry) => entry.deletedAt === null && entry.tags.includes(name),
    );
  return [tag, tag.replace(/^#+\s*/, "")].find(has) ?? null;
}

/** Newest first, or the tag that no entry has. */
export function listed(
  entries: readonly Entry[],
  { tags, date = "", from = "", to, last, search }: ListAsked,
  now: number,
  today: string,
): PlacedEntry[] | { noTag: string } {
  const names: string[] = [];
  for (const tag of tags) {
    const name = known(tag, entries);
    if (name === null) return { noTag: tag };
    names.push(name);
  }
  // Seven days are today and the six before it; six hours are counted back from this minute.
  const sinceTime =
    last?.unit === "hour" ? now - last.count * 3_600_000 : -Infinity;
  const since =
    last === undefined || last.unit === "hour"
      ? ""
      : moment
          .utc(today)
          .subtract(last.count, last.unit)
          .add(1, "day")
          .locale("en")
          .format("YYYY-MM-DD");
  return searchEntries(entries, { ...NO_SEARCH, tags: names, text: search })
    .map((entry) => placeEntry(entry, now))
    .filter(
      (placed) =>
        placed.date.startsWith(date) &&
        placed.date.slice(0, from.length) >= from &&
        (to === undefined || placed.date.slice(0, to.length) <= to) &&
        // Not "until today": further east, one made just now may be tomorrow's.
        (last === undefined ||
          (placed.date >= since &&
            Date.parse(placed.entry.pinnedAt) >= sinceTime &&
            !placed.future)),
    )
    .sort(newestFirst);
}
