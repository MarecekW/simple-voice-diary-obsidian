// The signed-in diary: who is signed in, the list of entries, and asking the server for news.
import { compareVersions, normalizeServerUrl } from "@repo/core";

import { EMPTY_LIST, pullList, type Entry, type List, type Tag } from "./list";
import type { ListStore } from "./list-store";
import {
  answer,
  CLIENT_VERSION,
  type Access,
  type Api,
  type Refusal,
} from "./server";

/** Kept whole in this device's secret storage, so that a token never goes to another server. */
type Session = {
  server: string;
  instanceId: string;
  userId: string;
  name: string;
  /** Empty once the server has ended the sign-in: the list stays, to be read. */
  token: string;
};

export type Problem =
  /** No answer from the server. */
  | "offline"
  /** The server ended the sign-in. */
  | "signedOut"
  /** The server wants a newer plugin. */
  | "outdated"
  /** The account has a temporary password. */
  | "password"
  /** The server answered something else that went wrong. */
  | "server";
export type SignInProblem =
  | Problem
  | "address"
  | "empty"
  | "credentials"
  | "tooOld"
  | "tooMany"
  | "device";

export type DiaryDeps = {
  connect: (server: string, access?: Access) => Api;
  secret: { read: () => string; write: (value: string) => void };
  lists: ListStore;
  now: () => number;
};

export type SignIn = {
  server: string;
  username: string;
  password: string;
  deviceName: string;
  platform: "android" | "ios" | "macos" | "windows" | "linux";
};

/** What the diary itself says for as long as it lasts, on every card and day. */
export const isAboutSignIn = (
  problem: string,
): problem is "signedOut" | "outdated" | "password" =>
  ["signedOut", "outdated", "password"].includes(problem);

export function problemOf(refusal: Refusal): Problem {
  if (refusal.code === "network") return "offline";
  if (refusal.status === 401) return "signedOut";
  if (refusal.status === 426) return "outdated";
  if (refusal.code === "auth.password_change_required") return "password";
  return refusal.status >= 500 ? "offline" : "server";
}

const keyOf = (session: Session): string =>
  `${session.instanceId}_${session.userId}`;

export class Diary {
  private session: Session | null = null;
  private list: List = EMPTY_LIST;
  private asking: Promise<void> | null = null;
  private client: { of: Session; api: Api } | null = null;
  private readonly listeners = new Set<() => void>();
  /** What went wrong the last time the server was asked; null when nothing did. */
  problem: Problem | null = null;
  /** When the server last told everything; null when it has not since Obsidian started. */
  askedAt: number | null = null;

  constructor(private readonly deps: DiaryDeps) {}

  /** Reads what this device has kept. The server is not asked. */
  async start(): Promise<void> {
    const kept = this.deps.secret.read();
    if (kept === "") return;
    let session: Session;
    try {
      session = JSON.parse(kept) as Session;
    } catch {
      return;
    }
    this.session = session;
    if (session.token === "") this.problem = "signedOut";
    let list = EMPTY_LIST;
    try {
      list = (await this.deps.lists.read(keyOf(session))) ?? EMPTY_LIST;
    } catch (error) {
      // Without it everything is asked for again.
      console.error("Simple Voice Diary: the kept list cannot be read", error);
    }
    // Signed out or in meanwhile: what was kept is older than what there is now.
    if (this.session !== session) return;
    this.list = list;
    this.changed();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }

  /** The account whose entries are shown; its sign-in may have ended. */
  get account(): { server: string; name: string } | null {
    return this.session;
  }
  /** The same for as long as the same person's entries are shown. */
  get accountKey(): string | null {
    return this.session === null ? null : keyOf(this.session);
  }
  get signedIn(): boolean {
    return this.session !== null && this.session.token !== "";
  }
  get isAsking(): boolean {
    return this.asking !== null;
  }
  /** Whether there is a list at all: false until the first one has come. */
  get hasList(): boolean {
    return this.list.cursor.epoch !== null;
  }
  /** Another one whenever anything in the list has changed. */
  get revision(): string {
    const { epoch, since } = this.list.cursor;
    return `${this.accountKey} ${epoch} ${since}`;
  }
  get entries(): Entry[] {
    return [...this.list.entries.values()];
  }
  entry(id: string): Entry | undefined {
    return this.list.entries.get(id);
  }
  /** The entry's tags in its order. One whose own row has not come yet has its plain name. */
  tagsOf(entry: Entry): Tag[] {
    return entry.tags.map(
      (name) =>
        this.list.tags.get(name) ?? { name, displayName: name, color: null },
    );
  }
  get loudnessMatching(): boolean {
    return this.list.loudnessMatching;
  }

  /** The server's client while signed in. */
  api(): Api | null {
    const { session } = this;
    if (session === null || session.token === "") return null;
    if (this.client?.of !== session)
      this.client = {
        of: session,
        api: this.deps.connect(session.server, session),
      };
    return this.client.api;
  }

  /** Asks for news; joins a question already on its way. Never fails: see `problem`. */
  refresh(): Promise<void> {
    this.asking ??= this.ask().finally(() => {
      this.asking = null;
      this.changed();
    });
    return this.asking;
  }

  /** Asks with a question that begins now, so that the answer has everything up to this moment. */
  async refreshNow(): Promise<void> {
    if (this.asking !== null) await this.asking;
    await this.refresh();
  }

  private async ask(): Promise<void> {
    const { session } = this;
    const api = this.api();
    if (session === null || api === null) return;
    // Told once the question is on its way, when `isAsking` says so.
    queueMicrotask(() => this.changed());
    const before = this.list;
    const { list, refusal } = await pullList(before, ({ since, epoch }) =>
      answer(
        api.GET("/api/v1/sync/changes", {
          params: {
            query: { since, limit: 500, ...(epoch === null ? {} : { epoch }) },
          },
        }),
        (page) => Array.isArray(page?.changes),
      ),
    );
    // Signed out or in as someone else meanwhile: this answer is not for them.
    if (this.session !== session) return;
    this.list = list;
    this.problem = refusal === null ? null : problemOf(refusal);
    if (refusal === null) this.askedAt = this.deps.now();
    if (this.problem === "signedOut") this.endedByServer(session);
    if (
      list.cursor.since !== before.cursor.since ||
      list.cursor.epoch !== before.cursor.epoch
    )
      await this.keep(session, list);
  }

  private async keep(session: Session, list: List): Promise<void> {
    try {
      await this.deps.lists.write(keyOf(session), list);
    } catch (error) {
      // The list in memory is whole; the next start asks for these changes again.
      console.error("Simple Voice Diary: the list cannot be kept", error);
    }
  }

  /** A request made with `api` was refused, which may be news about the sign-in itself. */
  noteRefusal(refusal: Refusal, api: Api): Problem {
    const problem = problemOf(refusal);
    const isAbout = isAboutSignIn(problem);
    // A late answer to an earlier sign-in says nothing about this one.
    if (isAbout && this.session !== null && api === this.api()) {
      this.problem = problem;
      if (problem === "signedOut") this.endedByServer(this.session);
      this.changed();
    }
    return problem;
  }
  private endedByServer(session: Session): void {
    this.session = { ...session, token: "" };
    this.remember(JSON.stringify(this.session));
  }
  private remember(secret: string): boolean {
    try {
      this.deps.secret.write(secret);
      return true;
    } catch (error) {
      console.error("Simple Voice Diary: the sign-in cannot be kept", error);
      return false;
    }
  }

  async signIn(input: SignIn): Promise<SignInProblem | null> {
    const server = normalizeServerUrl(input.server);
    if (!URL.canParse(server)) return "address";
    if (input.username.trim() === "" || input.password === "") return "empty";
    const api = this.deps.connect(server);
    const health = await answer(
      api.GET("/healthz"),
      (value) => typeof value === "object" && value !== null,
    );
    if (!health.ok)
      return health.status === 404 ? "address" : problemOf(health);
    const { instanceId, minClientVersion } = health.value;
    // Some other server's page can answer 200 as well.
    if (typeof instanceId !== "string") return "address";
    if (compareVersions(CLIENT_VERSION, minClientVersion) < 0)
      return "outdated";

    const { username, password, deviceName, platform } = input;
    const signedIn = await answer(
      api.POST("/api/v1/auth/login", {
        body: { username, password, deviceName, platform, readOnly: true },
      }),
      (value) => typeof value?.token === "string",
    );
    if (!signedIn.ok) return signInProblem(signedIn);
    const { token, me } = signedIn.value;
    if (me.user.mustChangePassword) {
      // Of no use until the password is changed, which ends every sign-in anyway.
      await answer(
        this.deps
          .connect(server, { instanceId, token })
          .POST("/api/v1/auth/logout"),
      );
      return "password";
    }

    const previous = this.session;
    const session: Session = {
      server,
      instanceId,
      userId: me.user.id,
      name: me.user.displayName,
      token,
    };
    if (!this.remember(JSON.stringify(session))) {
      await answer(
        this.deps
          .connect(server, { instanceId, token })
          .POST("/api/v1/auth/logout"),
      );
      return "device";
    }
    if (previous === null || keyOf(previous) !== keyOf(session)) {
      if (previous !== null) await this.forget(previous);
      this.list = EMPTY_LIST;
    }
    this.session = session;
    this.problem = null;
    this.askedAt = null;
    this.changed();
    await this.refreshNow();
    return null;
  }

  /** Ends the sign-in and deletes the list. False when the server could not be told. */
  async signOut(): Promise<boolean> {
    const { session } = this;
    const api = this.api();
    if (session === null) return true;
    this.session = null;
    this.list = EMPTY_LIST;
    this.problem = null;
    this.askedAt = null;
    // A secret cannot be removed: an empty one means signed out.
    this.remember("");
    this.changed();
    await this.forget(session);
    if (api === null) return true;
    const told = await answer(api.POST("/api/v1/auth/logout"));
    return told.ok || told.status === 401;
  }

  private async forget(session: Session): Promise<void> {
    try {
      await this.deps.lists.remove(keyOf(session));
    } catch (error) {
      console.error(
        "Simple Voice Diary: the kept list cannot be deleted",
        error,
      );
    }
  }
}

function signInProblem(refusal: Refusal): SignInProblem {
  if (refusal.code === "auth.invalid_credentials") return "credentials";
  if (refusal.status === 429) return "tooMany";
  if (refusal.code === "request.invalid") {
    // A name or password no account can have is told apart by its field. Anything else the server does
    // not know is the read-only sign-in: it is older than that.
    const { issues = [] } = (refusal.details ?? {}) as {
      issues?: { path?: string }[];
    };
    return issues.some(({ path }) => path === "username" || path === "password")
      ? "credentials"
      : "tooOld";
  }
  return problemOf(refusal);
}
