// Talking to the diary's server: the diary's own typed client, whose requests go out through
// Obsidian, since the server allows no web page to call it.
import { version as CLIENT_VERSION } from "@diary/server.json";
import {
  createApiClient,
  type ApiClient,
  type components,
} from "@repo/api-client";
import type { requestUrl } from "obsidian";

export { CLIENT_VERSION };
export type Schemas = components["schemas"];
export type Api = ApiClient;

const ANSWER_MS = 30_000;
/** A piece of a recording may come over a slow connection. */
const PIECE_MS = 180_000;

/** Obsidian's request cannot be broken off, so one that takes too long is left behind. */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new TypeError("no answer in time")),
      ms,
    );
    work.then(resolve, reject).finally(() => window.clearTimeout(timer));
  });
}

/** `fetch` over Obsidian's `requestUrl`. */
export function fetchThrough(ask: typeof requestUrl): typeof globalThis.fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const text = await request.text();
    const answer = await within(
      request.headers.has("Range") ? PIECE_MS : ANSWER_MS,
      ask({
        url: request.url,
        method: request.method,
        headers: Object.fromEntries(request.headers),
        ...(text === "" ? {} : { body: text }),
        // An error's status and code are ours to read.
        throw: false,
      }),
    );
    // A Response of these statuses may not have a body, not even an empty one.
    const bodiless = [204, 205, 304].includes(answer.status);
    return new Response(bodiless ? null : answer.arrayBuffer, {
      status: answer.status,
      headers: answer.headers,
    });
  };
}

export type Access = { instanceId: string; token: string };

/**
 * Asks who is there before each request that carries the token. Obsidian follows a redirect with
 * every header, and cannot be told not to: the sign-in page of a proxy would be given the token.
 * Asked in both places: a proxy may let everybody see /healthz and nothing else.
 */
const onlyTo =
  (
    server: string,
    instanceId: string,
    send: typeof globalThis.fetch,
  ): typeof globalThis.fetch =>
  async (input, init) => {
    const ask = async (path: string): Promise<Record<string, unknown>> => {
      const headers = { "X-Client-Version": CLIENT_VERSION };
      const reply = await send(`${server}${path}`, { headers });
      return ((await reply.json()) ?? {}) as Record<string, unknown>;
    };
    const [health, refusal] = await Promise.all([
      ask("/healthz"),
      ask("/api/v1/auth/me"),
    ]);
    if (
      typeof health.instanceId !== "string" ||
      !["auth.required", "client.outdated"].includes(String(refusal.code))
    )
      throw new TypeError("not a diary's server");
    // Another diary's server, or this one begun anew: it would not know the token.
    return health.instanceId === instanceId
      ? send(input, init)
      : Response.json({ code: "auth.required" }, { status: 401 });
  };

export function connect(
  ask: typeof requestUrl,
  server: string,
  access?: Access,
): Api {
  const send = fetchThrough(ask);
  return createApiClient({
    baseUrl: server,
    clientVersion: CLIENT_VERSION,
    getToken: () => access?.token,
    fetch:
      access === undefined ? send : onlyTo(server, access.instanceId, send),
  });
}

export type Refusal = {
  ok: false;
  status: number;
  code: string;
  details: unknown;
};
export type Answer<T> = { ok: true; value: T; response: Response } | Refusal;

/** No answer, or one that is not the server's: a proxy's error page, a hotel's sign-in page. */
export const NO_SERVER = "network";

export async function answer<T>(
  sent: Promise<{ data?: T; error?: unknown; response: Response }>,
  /** Whether it looks like the answer it should be: a proxy can say 200 to anything. */
  isRight: (value: Partial<T> | null | undefined) => boolean = () => true,
): Promise<Answer<T>> {
  try {
    const { data, error, response } = await sent;
    if (response.ok && isRight(data))
      return { ok: true, value: data as T, response };
    const { code, details } = (
      typeof error === "object" && error !== null ? error : {}
    ) as {
      code?: unknown;
      details?: unknown;
    };
    return {
      ok: false,
      status: response.status,
      code: typeof code === "string" ? code : NO_SERVER,
      details,
    };
  } catch {
    return { ok: false, status: 0, code: NO_SERVER, details: undefined };
  }
}
