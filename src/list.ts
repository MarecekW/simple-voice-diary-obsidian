// The diary's entries as this device knows them, and bringing them up to date. The plugin only
// reads, so this is the pulling half of the apps' sync and is held to the same shared cases.
import type { Answer, Refusal, Schemas } from "./server";

export type Entry = Schemas["EntryDto"];
export type Tag = Schemas["TagDto"];
export type Page = Schemas["ChangesPageDto"];

export type List = {
  cursor: { since: number; epoch: string | null };
  entries: ReadonlyMap<string, Entry>;
  tags: ReadonlyMap<string, Tag>;
  loudnessMatching: boolean;
};

export const EMPTY_LIST: List = {
  cursor: { since: 0, epoch: null },
  entries: new Map(),
  tags: new Map(),
  loudnessMatching: true,
};

/** How often one pull starts again from nothing before it gives up: a server restored just then. */
const RESTARTS = 3;

function withPage(list: List, page: Page): List {
  const entries = new Map(list.entries);
  const tags = new Map(list.tags);
  let { loudnessMatching } = list;
  for (const change of page.changes) {
    switch (change.kind) {
      case "entry.upsert":
        entries.set(change.data.id, change.data);
        break;
      case "entry.delete":
        entries.delete(change.id);
        break;
      case "tag.upsert":
        tags.set(change.data.name, change.data);
        break;
      case "tag.delete":
        tags.delete(change.name);
        break;
      case "settings.upsert":
        ({ loudnessMatching = true } = change.data.settings as {
          loudnessMatching?: boolean;
        });
        break;
    }
  }
  return {
    cursor: { since: page.nextSince, epoch: page.epoch },
    entries,
    tags,
    loudnessMatching,
  };
}

/**
 * Asks for changes until there are no more. A page that fails leaves the list at the last page
 * that arrived. When the server says that the list is another server's or from before a restore,
 * a new one is made from nothing and takes the old one's place only once it is whole.
 */
export async function pullList(
  list: List,
  ask: (cursor: List["cursor"]) => Promise<Answer<Page>>,
): Promise<{ list: List; refusal: Refusal | null }> {
  let good = list;
  let next = list;
  let restarts = 0;
  for (;;) {
    const page = await ask(next.cursor);
    if (page.ok) {
      next = withPage(next, page.value);
      if (restarts === 0 || !page.value.hasMore) good = next;
      if (!page.value.hasMore) return { list: good, refusal: null };
      continue;
    }
    if (page.code !== "sync.resync" || restarts === RESTARTS)
      return { list: good, refusal: page };
    restarts += 1;
    const { epoch } = (page.details ?? {}) as { epoch?: string };
    next = { ...EMPTY_LIST, cursor: { since: 0, epoch: epoch ?? null } };
  }
}
