import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  EMPTY_LIST,
  pullList,
  type Entry,
  type List,
  type Page,
  type Tag,
} from "../src/list";
import type { Answer } from "../src/server";
import { entry } from "./fakes";

const page = (
  since: number,
  changes: unknown[],
  hasMore = false,
  epoch = "e1",
): Answer<Page> => ({
  ok: true,
  value: { epoch, changes, nextSince: since, hasMore } as Page,
  response: new Response(),
});
const refused = (
  status: number,
  code: string,
  details?: unknown,
): Answer<Page> => ({
  ok: false,
  status,
  code,
  details,
});
const upsert = (id: string) => ({
  kind: "entry.upsert",
  seq: 1,
  data: entry(id),
});

/** Answers in turn, and what was asked. */
function server(...answers: Answer<Page>[]) {
  const asked: List["cursor"][] = [];
  const ask = async (cursor: List["cursor"]): Promise<Answer<Page>> => {
    asked.push(cursor);
    const next = answers.shift();
    if (next === undefined) throw new Error("asked too often");
    return next;
  };
  return { ask, asked };
}

// The apps' own cases of a pull. In the third the apps also send again what a restored server
// does not have; the plugin has nothing to send, so only what it asks and its place are compared.
type Step = {
  action: string;
  server: { reply?: { status: number; body: Record<string, unknown> } }[];
  requests: { query: Record<string, string> }[];
  expect: {
    cursor: List["cursor"];
    entries: Partial<Entry>[];
    tags?: unknown[];
  };
};
type Vector = {
  initial: {
    cursor: List["cursor"];
    entries: Entry[];
    tags: Tag[];
  };
  steps: Step[];
};
const vector = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(
        `../node_modules/simple-voice-diary/spec/sync/vectors/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  ) as Vector;

describe("the diary's shared cases of a pull", () => {
  it.each([
    "pull-pages-until-done",
    "failed-page-keeps-cursor",
    "unknown-tag-in-a-page",
    "resync-after-epoch-change",
  ])("%s", async (name) => {
    const { initial, steps } = vector(name);
    let list = {
      ...EMPTY_LIST,
      cursor: initial.cursor,
      entries: new Map(initial.entries.map((e) => [e.id, e])),
      tags: new Map(initial.tags.map((t) => [t.name, t])),
    } as List;
    for (const step of steps.filter(({ action }) => action === "pull")) {
      const { ask, asked } = server(
        ...step.server.map(({ reply }): Answer<Page> => {
          if (reply === undefined) return refused(0, "network");
          if (reply.status === 200)
            return {
              ok: true,
              value: reply.body as Page,
              response: new Response(),
            };
          return refused(
            reply.status,
            String(reply.body.code),
            reply.body.details,
          );
        }),
      );
      ({ list } = await pullList(list, ask));
      expect(
        asked.map(({ since, epoch }) => ({ since: String(since), epoch })),
      ).toEqual(
        step.requests.map(({ query }) => ({
          since: query.since,
          epoch: query.epoch,
        })),
      );
      expect(list.cursor).toEqual(step.expect.cursor);
      const theirs = step.expect.entries.filter((e) => e.version !== 0);
      expect([...list.entries.values()]).toEqual(
        theirs.map((e) => expect.objectContaining(e) as unknown),
      );
      if (step.expect.tags !== undefined)
        expect([...list.tags.values()]).toEqual(step.expect.tags);
    }
  });
});

describe("pulling the list", () => {
  it("takes away what was deleted for good, and keeps what is in the trash", async () => {
    const first = server(page(3, [upsert("a"), upsert("b")]));
    const { list } = await pullList(EMPTY_LIST, first.ask);
    const trashed = {
      kind: "entry.upsert",
      seq: 4,
      data: entry("a", { deletedAt: "2026" }),
    };
    const second = server(
      page(5, [trashed, { kind: "entry.delete", seq: 5, id: "b" }]),
    );
    const { list: after } = await pullList(list, second.ask);
    expect([...after.entries.keys()]).toEqual(["a"]);
    expect(after.entries.get("a")?.deletedAt).toBe("2026");
  });

  it("keeps the old list whole when making a new one is cut off", async () => {
    const { list: old } = await pullList(
      EMPTY_LIST,
      server(page(9, [upsert("old")])).ask,
    );
    const cut = server(
      refused(409, "sync.resync", { epoch: "e2" }),
      page(1, [upsert("new")], true, "e2"),
      refused(0, "network"),
    );
    const { list, refusal } = await pullList(old, cut.ask);
    expect(list).toBe(old);
    expect(refusal?.code).toBe("network");
  });

  it("gives up on a server that never stops asking to start again", async () => {
    const again = refused(409, "sync.resync", { epoch: "e2" });
    const { refusal } = await pullList(
      EMPTY_LIST,
      server(again, again, again, again).ask,
    );
    expect(refusal?.code).toBe("sync.resync");
  });
});
