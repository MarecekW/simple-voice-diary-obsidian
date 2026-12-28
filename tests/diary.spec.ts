import { describe, expect, it, vi } from "vitest";
import type { RequestUrlParam } from "obsidian";

import { Diary, type DiaryDeps, type SignIn } from "../src/diary";
import { connect } from "../src/server";
import { asking, entry, memoryLists, type Reply } from "./fakes";

const PASSWORD = "a long password";
const FORM: SignIn = {
  server: "diary.example.com",
  username: "sam",
  password: PASSWORD,
  deviceName: "Obsidian on Mac",
  platform: "macos",
};

/** A server with one entry, any of whose answers a test can change. */
function world() {
  const answers: Record<
    string,
    (request: RequestUrlParam) => Reply | Promise<Reply>
  > = {
    "GET /healthz": () => ({
      status: 200,
      json: { status: "ok", instanceId: "i1", minClientVersion: "0.1.5" },
    }),
    "GET /api/v1/auth/me": () => ({
      status: 401,
      json: { code: "auth.required" },
    }),
    "POST /api/v1/auth/login": () => ({
      status: 200,
      json: {
        token: "secret-token",
        me: {
          user: { id: "u1", displayName: "Sam", mustChangePassword: false },
        },
      },
    }),
    "POST /api/v1/auth/logout": () => ({ status: 204 }),
    "GET /api/v1/sync/changes": ({ url }) => {
      const since = Number(new URL(url).searchParams.get("since"));
      const changes =
        since < 5 ? [{ kind: "entry.upsert", seq: 5, data: entry("a") }] : [];
      return {
        status: 200,
        json: { epoch: "e1", changes, nextSince: 5, hasMore: false },
      };
    },
  };
  const { ask, sent } = asking((request) => {
    const on = `${request.method} ${new URL(request.url).pathname}`;
    const found = answers[on];
    if (found === undefined) throw new Error(`not expected: ${on}`);
    return found(request);
  });
  const lists = memoryLists();
  let secret = "";
  const deps = {
    connect: (server, access) => connect(ask, server, access),
    secret: { read: () => secret, write: (value) => (secret = value) },
    lists,
    now: () => 1000,
  } satisfies DiaryDeps;
  const make = () => new Diary(deps);
  return { answers, sent, lists, deps, make, secret: () => secret };
}
const refuse = (status: number, code: string, details?: unknown) => () => ({
  status,
  json: { code, details },
});

describe("signing in", () => {
  it("asks to read only, keeps no password, and brings the list", async () => {
    const w = world();
    const diary = w.make();
    expect(await diary.signIn(FORM)).toBeNull();
    const login = w.sent.find(({ url }) => url.endsWith("/login"));
    expect(JSON.parse(login?.body as string)).toMatchObject({
      readOnly: true,
      platform: "macos",
    });
    expect(diary.entries.map(({ id }) => id)).toEqual(["a"]);
    expect(w.secret()).toContain("secret-token");
    expect(w.secret() + JSON.stringify([...w.lists.kept])).not.toContain(
      PASSWORD,
    );
    expect(JSON.stringify([...w.lists.kept])).not.toContain("secret-token");
  });

  it.each([
    ["credentials", "login", refuse(401, "auth.invalid_credentials")],
    ["tooMany", "login", refuse(429, "rate_limited")],
    [
      "tooOld",
      "login",
      refuse(400, "request.invalid", {
        issues: [{ path: "", message: "Unrecognized key" }],
      }),
    ],
    [
      "credentials",
      "login",
      refuse(400, "request.invalid", { issues: [{ path: "username" }] }),
    ],
    [
      "credentials",
      "login",
      refuse(400, "request.invalid", { issues: [{ path: "password" }] }),
    ],
    ["address", "health", () => ({ status: 200, json: { hello: "world" } })],
    [
      "outdated",
      "health",
      () => ({
        status: 200,
        json: { instanceId: "i1", minClientVersion: "99.0.0" },
      }),
    ],
    ["offline", "health", () => Promise.reject(new Error("offline"))],
  ] as const)("says %s", async (problem, where, reply) => {
    const w = world();
    w.answers[where === "login" ? "POST /api/v1/auth/login" : "GET /healthz"] =
      reply;
    const diary = w.make();
    expect(await diary.signIn(FORM)).toBe(problem);
    expect(diary.signedIn).toBe(false);
    expect(w.secret()).toBe("");
  });

  it("asks nobody without a username or a password", async () => {
    const w = world();
    const diary = w.make();
    expect(await diary.signIn({ ...FORM, password: "" })).toBe("empty");
    expect(await diary.signIn({ ...FORM, username: " " })).toBe("empty");
    expect(w.sent).toEqual([]);
  });

  it("does not stay signed in with a temporary password", async () => {
    const w = world();
    w.answers["POST /api/v1/auth/login"] = () => ({
      status: 200,
      json: {
        token: "x",
        me: { user: { id: "u1", displayName: "S", mustChangePassword: true } },
      },
    });
    const diary = w.make();
    expect(await diary.signIn(FORM)).toBe("password");
    expect(w.sent.at(-1)?.url).toContain("/logout");
    expect(diary.signedIn).toBe(false);
  });
});

describe("the list between starts", () => {
  it("is read from this device, and only news is asked for", async () => {
    const w = world();
    await w.make().signIn(FORM);
    const again = w.make();
    await again.start();
    expect(again.entries).toHaveLength(1);
    expect(again.askedAt).toBeNull();
    await again.refresh();
    expect(w.sent.at(-1)?.url).toContain("since=5&limit=500&epoch=e1");
    expect(again.askedAt).toBe(1000);
  });

  it("stays when the server cannot be reached", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    w.answers["GET /api/v1/sync/changes"] = () =>
      Promise.reject(new Error("offline"));
    await diary.refresh();
    expect(diary.problem).toBe("offline");
    expect(diary.entries).toHaveLength(1);
    expect(diary.signedIn).toBe(true);
  });

  it("stays when the server ends the sign-in, and the token goes", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    w.answers["GET /api/v1/sync/changes"] = refuse(401, "auth.required");
    await diary.refresh();
    expect([diary.problem, diary.signedIn]).toEqual(["signedOut", false]);
    expect(diary.entries).toHaveLength(1);
    expect(w.secret()).not.toContain("secret-token");
    const again = w.make();
    await again.start();
    expect([again.entries.length, again.signedIn, again.problem]).toEqual([
      1,
      false,
      "signedOut",
    ]);
  });

  it("goes when the user signs out", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    expect(await diary.signOut()).toBe(true);
    expect([diary.entries.length, w.lists.kept.size, w.secret()]).toEqual([
      0,
      0,
      "",
    ]);
    expect(w.sent.at(-1)?.headers).toMatchObject({
      authorization: "Bearer secret-token",
    });
  });

  it("says when the server could not be told of signing out", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    w.answers["POST /api/v1/auth/logout"] = () =>
      Promise.reject(new Error("offline"));
    expect(await diary.signOut()).toBe(false);
    expect(diary.signedIn).toBe(false);
  });
});

describe("a start while something else happens", () => {
  it("never puts what was kept over a new sign-in's list", async () => {
    const w = world();
    let let_go = (): void => undefined;
    const slow = new Promise<void>((resolve) => (let_go = resolve));
    const read = w.lists.read.bind(w.lists);
    w.lists.read = async (key) => {
      const kept = await read(key);
      await slow;
      return kept;
    };
    let secret = "";
    const starts: Promise<void>[] = [];
    // As Obsidian does it: whoever listens is told within the writing itself.
    const diary = new Diary({
      ...w.deps,
      secret: {
        read: () => secret,
        write: (value) => {
          secret = value;
          if (diary.account === null) starts.push(diary.start());
        },
      },
    });
    await diary.signIn(FORM);
    let_go();
    await Promise.all(starts);
    expect(starts).toHaveLength(1);
    expect(diary.entries).toHaveLength(1);
  });

  it("never brings the list back after signing out", async () => {
    const w = world();
    await w.make().signIn(FORM);
    const diary = w.make();
    const started = diary.start();
    await diary.signOut();
    await started;
    expect([diary.entries, diary.account]).toEqual([[], null]);
  });
});

describe("an answer that is no answer", () => {
  it.each([
    [{ status: 200 }],
    [{ status: 200, json: { hello: 1 } }],
    [{ status: 200, json: null }],
  ])("%j counts as no connection", async (reply) => {
    const w = world();
    const diary = w.make();
    w.answers["POST /api/v1/auth/login"] = () => reply;
    expect(await diary.signIn(FORM)).toBe("offline");
    const other = world();
    const signedIn = other.make();
    await signedIn.signIn(FORM);
    other.answers["GET /api/v1/sync/changes"] = () => reply;
    await signedIn.refresh();
    expect([signedIn.problem, signedIn.entries.length]).toEqual(["offline", 1]);
  });
});

describe("a refusal elsewhere", () => {
  const ended = {
    ok: false,
    status: 401,
    code: "auth.required",
    details: undefined,
  } as const;

  it("ends the sign-in it was about, and no later one", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    const earlier = diary.api();
    await diary.signIn(FORM);
    if (earlier === null) throw new Error("not signed in");
    diary.noteRefusal(ended, earlier);
    expect(diary.signedIn).toBe(true);
    const now = diary.api();
    if (now === null) throw new Error("not signed in");
    diary.noteRefusal(ended, now);
    expect([diary.signedIn, diary.problem]).toEqual([false, "signedOut"]);
  });
});

describe("the revision", () => {
  it("changes with the list, and not with being asked", async () => {
    const w = world();
    const diary = w.make();
    const empty = diary.revision;
    await diary.signIn(FORM);
    const full = diary.revision;
    expect(full).not.toBe(empty);
    await diary.refresh();
    expect(diary.revision).toBe(full);
    w.answers["GET /api/v1/sync/changes"] = () => ({
      status: 200,
      json: {
        epoch: "e1",
        changes: [{ kind: "entry.upsert", seq: 6, data: entry("b") }],
        nextSince: 6,
        hasMore: false,
      },
    });
    await diary.refresh();
    expect(diary.revision).not.toBe(full);
  });
});

describe("asking for news", () => {
  it("asks once at a time, and again for someone who needs what is there now", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    const asked = () =>
      w.sent.filter(({ url }) => url.includes("/sync/changes")).length;
    const before = asked();
    await Promise.all([diary.refresh(), diary.refresh()]);
    expect(asked() - before).toBe(1);
    await Promise.all([diary.refresh(), diary.refreshNow()]);
    expect(asked() - before).toBe(3);
  });

  it("drops an answer that comes after signing out", async () => {
    const w = world();
    const diary = w.make();
    await diary.signIn(FORM);
    let let_go = (): void => undefined;
    const held = new Promise<void>((resolve) => (let_go = resolve));
    w.answers["GET /api/v1/sync/changes"] = async () => {
      await held;
      return {
        status: 200,
        json: {
          epoch: "e1",
          changes: [{ kind: "entry.upsert", seq: 6, data: entry("b") }],
          nextSince: 6,
          hasMore: false,
        },
      };
    };
    const asking = diary.refresh();
    await diary.signOut();
    let_go();
    await asking;
    expect(diary.entries).toEqual([]);
    expect(w.lists.kept.size).toBe(0);
  });

  it("goes on when this device cannot keep the list", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const w = world();
    w.lists.write = () => Promise.reject(new Error("full"));
    const diary = w.make();
    expect(await diary.signIn(FORM)).toBeNull();
    expect(diary.entries).toHaveLength(1);
    expect(said).toHaveBeenCalled();
    said.mockRestore();
  });
});
