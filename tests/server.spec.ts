import { describe, expect, it } from "vitest";

import { fetchRecording, PIECE_BYTES } from "../src/recording";
import { answer, connect } from "../src/server";
import { asking, type Reply } from "./fakes";

const SERVER = "https://diary.example.com";
const ACCESS = { instanceId: "i1", token: "secret" };

describe("asking through Obsidian", () => {
  it("sends the version and the token, and never lets Obsidian throw", async () => {
    const { ask, sent } = asking(({ url }) => ({
      status: url.endsWith("/healthz") ? 200 : 401,
      json: { status: "ok", instanceId: "i1", code: "auth.required" },
    }));
    const got = await answer(connect(ask, SERVER, ACCESS).GET("/healthz"));
    expect(got).toMatchObject({ ok: true, value: { status: "ok" } });
    expect(sent[2]).toMatchObject({
      url: `${SERVER}/healthz`,
      method: "GET",
      throw: false,
    });
    expect(sent[2]?.headers).toMatchObject({
      authorization: "Bearer secret",
      "x-client-version": expect.stringMatching(/^\d+\.\d+\.\d+$/) as unknown,
    });
  });

  it.each([
    ["a proxy's sign-in page", new TextEncoder().encode("<h1>Sign in</h1>")],
    ["some other service", new TextEncoder().encode('{"status":"ok"}')],
    ["another diary", new TextEncoder().encode('{"instanceId":"i2"}')],
  ])("gives the token to nobody else: %s", async (_who, bytes) => {
    const { ask, sent } = asking(() => ({ status: 200, bytes }));
    const got = await answer(
      connect(ask, SERVER, ACCESS).GET("/api/v1/auth/me"),
    );
    expect(got.ok).toBe(false);
    expect(JSON.stringify(sent)).not.toContain(ACCESS.token);
  });

  it("gives the token to no proxy that lets only /healthz through", async () => {
    const { ask, sent } = asking(({ url }) =>
      url.endsWith("/healthz")
        ? { status: 200, json: { instanceId: "i1" } }
        : { status: 200, bytes: new TextEncoder().encode("<h1>Sign in</h1>") },
    );
    const got = await answer(
      connect(ask, SERVER, ACCESS).GET("/api/v1/auth/me"),
    );
    expect(got).toMatchObject({ ok: false, code: "network" });
    expect(JSON.stringify(sent)).not.toContain(ACCESS.token);
  });

  it("takes an answer without a body", async () => {
    const { ask } = asking(() => ({ status: 204 }));
    expect(
      (await answer(connect(ask, SERVER).POST("/api/v1/auth/logout"))).ok,
    ).toBe(true);
  });

  it("knows the server's own refusal from anybody else's", async () => {
    const from = async (reply: Reply) => {
      const { ask } = asking(() => reply);
      return answer(connect(ask, SERVER).GET("/api/v1/auth/me"));
    };
    const html = new TextEncoder().encode("<h1>401</h1>");
    expect(
      await from({ status: 401, json: { code: "auth.required" } }),
    ).toMatchObject({
      status: 401,
      code: "auth.required",
    });
    expect(await from({ status: 401, bytes: html })).toMatchObject({
      code: "network",
    });
    expect(await from({ status: 200, bytes: html })).toMatchObject({
      code: "network",
    });
  });

  it("reads no connection as no answer", async () => {
    const { ask } = asking(() => {
      throw new Error("net::ERR_INTERNET_DISCONNECTED");
    });
    expect(await answer(connect(ask, SERVER).GET("/healthz"))).toMatchObject({
      code: "network",
    });
  });
});

describe("fetching a recording", () => {
  const whole = new Uint8Array(PIECE_BYTES + 10).map((_, i) => i % 251);
  const ranged = asking(({ headers }) => {
    const [, from = 0, to = 0] =
      /bytes=(\d+)-(\d+)/.exec(headers?.range ?? "")?.map(Number) ?? [];
    const bytes = whole.slice(from, to + 1);
    return {
      status: 206,
      bytes,
      headers: {
        "content-range": `bytes ${from}-${from + bytes.length - 1}/${whole.length}`,
      },
    };
  });

  it("joins the pieces, and says how much is here", async () => {
    const parts: number[] = [];
    const api = connect(ranged.ask, SERVER);
    const got = await fetchRecording(
      api,
      "a",
      () => true,
      (part) => parts.push(part),
    );
    expect(new Uint8Array(await (got as Blob).arrayBuffer())).toEqual(whole);
    expect(parts).toHaveLength(2);
    expect(parts[1]).toBe(1);
  });

  it("takes the whole file from a proxy that knows no pieces", async () => {
    const { ask, sent } = asking(() => ({ status: 200, bytes: whole }));
    const got = await fetchRecording(
      connect(ask, SERVER),
      "a",
      () => true,
      () => undefined,
    );
    expect((got as Blob).size).toBe(whole.length);
    expect(sent).toHaveLength(1);
  });

  it("stops after the piece under way when it is not wanted any more", async () => {
    const { ask, sent } = asking(() => ({
      status: 206,
      bytes: whole.slice(0, 10),
      headers: { "content-range": `bytes 0-9/${whole.length}` },
    }));
    expect(
      await fetchRecording(
        connect(ask, SERVER),
        "a",
        () => false,
        () => undefined,
      ),
    ).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it.each([
    ["no range", 206, undefined],
    ["another place", 206, "bytes 5-14/100"],
    ["an empty piece", 206, "bytes 0-9/100"],
  ])("takes no damaged recording: %s", async (name, status, range) => {
    const { ask } = asking(() => ({
      status,
      bytes: name === "an empty piece" ? new Uint8Array() : whole.slice(0, 10),
      ...(range === undefined ? {} : { headers: { "content-range": range } }),
    }));
    expect(
      await fetchRecording(
        connect(ask, SERVER),
        "a",
        () => true,
        () => undefined,
      ),
    ).toMatchObject({ ok: false, code: "network" });
  });

  it("does not add a whole file to a first piece", async () => {
    let asked = 0;
    const { ask } = asking(() =>
      (asked += 1) === 1
        ? {
            status: 206,
            bytes: whole.slice(0, 10),
            headers: { "content-range": `bytes 0-9/${whole.length}` },
          }
        : { status: 200, bytes: whole },
    );
    expect(
      await fetchRecording(
        connect(ask, SERVER),
        "a",
        () => true,
        () => undefined,
      ),
    ).toMatchObject({ ok: false, code: "network" });
  });

  it("gives the server's refusal", async () => {
    const { ask } = asking(() => ({
      status: 409,
      json: { code: "audio.not_ready" },
    }));
    expect(
      await fetchRecording(
        connect(ask, SERVER),
        "a",
        () => true,
        () => undefined,
      ),
    ).toMatchObject({ status: 409, code: "audio.not_ready" });
  });
});
