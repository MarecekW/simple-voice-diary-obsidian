import type { requestUrl, RequestUrlParam, RequestUrlResponse } from "obsidian";

import type { Entry, List } from "../src/list";
import type { ListStore } from "../src/list-store";

export const entry = (id: string, change: Partial<Entry> = {}): Entry => ({
  id,
  pinnedAt: "2026-12-28T07:15:00.000Z",
  pinnedTz: "Europe/Bratislava",
  pinnedLocalDate: "2026-12-28",
  recordedAt: "2026-12-28T07:15:00.000Z",
  recordedTz: "Europe/Bratislava",
  title: "Morning walk",
  note: null,
  tags: [],
  deletedAt: null,
  audioStatus: "ready",
  audioDurationMs: 222_000,
  audioSize: 1000,
  audioSha256: "aa",
  audioLoudnessLufs: -20,
  version: 1,
  createdAt: "2026-12-28T07:15:00.000Z",
  updatedAt: "2026-12-28T07:15:00.000Z",
  ...change,
});

export type Reply = {
  status: number;
  json?: unknown;
  bytes?: Uint8Array;
  headers?: Record<string, string>;
};

/** Obsidian's `requestUrl` with a server made of a function; a thrown error is no connection. */
export function asking(
  reply: (request: RequestUrlParam) => Reply | Promise<Reply>,
) {
  const sent: RequestUrlParam[] = [];
  const ask = (async (request: RequestUrlParam) => {
    sent.push(request);
    const { status, json, bytes, headers = {} } = await reply(request);
    const body =
      bytes ??
      new TextEncoder().encode(json === undefined ? "" : JSON.stringify(json));
    return {
      status,
      headers: { "content-type": "application/json", ...headers },
      arrayBuffer: body.slice().buffer,
    } as Partial<RequestUrlResponse>;
  }) as unknown as typeof requestUrl;
  return { ask, sent };
}

export function memoryLists(): ListStore & { kept: Map<string, List> } {
  const kept = new Map<string, List>();
  return {
    kept,
    read: async (key) => kept.get(key),
    write: async (key, list) => void kept.set(key, list),
    remove: async (key) => void kept.delete(key),
  };
}
