// A diary server on this computer with invented entries, one for every kind of card the demo
// vault shows. It runs until it is stopped:
//   node scripts/demo-server.mjs [folder of a built simple-voice-diary]
// Needs ffmpeg, and `npm run build -w server` in that folder.
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const root = resolve(import.meta.dirname, "..");
const diary = resolve(
  process.argv[2] ?? resolve(root, "../simple-voice-diary"),
);
const { version } = JSON.parse(
  readFileSync(resolve(diary, "apps/server/package.json"), "utf8"),
);
const PORT = 54190;
const base = `http://127.0.0.1:${PORT}`;
/** The invented account of the demo vault. */
const account = { username: "sam", password: "demo-vault-1" };

const audio = resolve(root, ".dev/audio");
const data = resolve(root, ".dev/server");
for (const folder of [audio, data]) mkdirSync(folder, { recursive: true });

const id = (n) => `01a2ba00-0000-7000-8000-${String(n).padStart(12, "0")}`;
const today = "2026-12-28";
const entries = [
  {
    n: 1,
    at: `${today}T07:15`,
    title: "Morning walk",
    note: "Two ideas for the garden, and the name of the book I keep forgetting.",
    tags: ["walk", "ideas"],
    seconds: 60,
    kbps: 64,
  },
  {
    n: 2,
    at: `${today}T09:40`,
    title: "Guitar, the new part",
    note: "Third try, the slow one",
    tags: ["music"],
    seconds: 600,
    kbps: 192,
  },
  {
    n: 3,
    at: `${today}T10:05`,
    title: "An hour in Hi-Fi",
    tags: ["music"],
    seconds: 3600,
    kbps: 192,
  },
  { n: 4, at: `${today}T10:20`, seconds: 20, kbps: 64 },
  {
    n: 5,
    at: "2026-12-27T19:30",
    title: "Lunch at the café",
    note: "What we agreed for the summer:\n\n- the tent\n- the boat\n```\nand a line of backticks",
    tags: ["family"],
    seconds: 95,
    kbps: 64,
  },
  {
    n: 6,
    at: "2026-12-26T15:48",
    title:
      "Snow on the hill, and a name so long that no card could ever show all of it",
    tags: ["walk", "a tag with spaces", "2026", "work", "family"],
    seconds: 30,
    kbps: 64,
  },
  {
    n: 7,
    at: "2026-12-25T09:00",
    title: "Still on the phone",
    note: "Its recording has not come yet.",
    tags: ["walk"],
  },
  {
    n: 8,
    at: "2026-12-25T10:00",
    title: "In the trash",
    tags: ["ideas"],
    seconds: 20,
    kbps: 64,
    isTrashed: true,
  },
];
const colors = {
  walk: "sage",
  ideas: "sand",
  music: "violet",
  family: "peach",
};

// Encoded before the server is asked anything: it closes a connection left idle.
await Promise.all(
  entries.map(async (e) => {
    const file = resolve(audio, `${e.n}-${e.seconds}-${e.kbps}.aac`);
    if (e.seconds === undefined || existsSync(file)) return;
    // A tone that changes every second, over noise, so that a jump or a gap is heard.
    const sound = `aevalsrc=0.25*sin(2*PI*t*(300+60*mod(floor(t)\\,8)))+0.06*(random(0)-0.5):s=48000:d=${e.seconds}`;
    await promisify(execFile)("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      sound,
      "-ac",
      "1",
      "-c:a",
      "aac",
      "-b:a",
      `${e.kbps}k`,
      "-f",
      "adts",
      `${file}.part`,
    ]);
    renameSync(`${file}.part`, file);
  }),
);

const server = spawn("node", [resolve(diary, "apps/server/dist/main.js")], {
  env: {
    ...process.env,
    PORT: String(PORT),
    // Its account stands in this file: nobody else on the network should reach it.
    HOST: "127.0.0.1",
    DATA_DIR: data,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.kill());
server.on("exit", (code) => process.exit(code ?? 0));
// Half the entries would look like a finished server to the next start.
process.on("uncaughtException", (error) => {
  console.error(error);
  server.removeAllListeners("exit");
  server.once("exit", () => {
    rmSync(data, { recursive: true, force: true });
    process.exit(1);
  });
  server.kill();
});

let token;
async function call(method, path, body, headers = {}) {
  const isRaw = body instanceof Uint8Array;
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(isRaw ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "X-Client-Version": version,
      ...headers,
    },
    body: isRaw ? body : body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text === "" ? null : JSON.parse(text);
}
for (let i = 0; ; i += 1) {
  try {
    await call("GET", "/healthz");
    break;
  } catch (error) {
    if (i === 100) throw error;
    await new Promise((done) => setTimeout(done, 100));
  }
}

const device = { deviceName: "Demo phone", platform: "android" };
const { needsSetup } = await call("GET", "/api/v1/setup/status");
if (needsSetup) {
  ({ token } = await call("POST", "/api/v1/setup/register", {
    ...account,
    displayName: "Sam",
    ...device,
  }));
  for (const e of entries) {
    const at = `${e.at}:00.000Z`;
    const zone = "Europe/Bratislava";
    await call("PUT", `/api/v1/entries/${id(e.n)}`, {
      mutationId: randomUUID(),
      fields: {
        pinnedAt: at,
        pinnedTz: zone,
        recordedAt: at,
        recordedTz: zone,
        title: e.title ?? null,
        note: e.note ?? null,
      },
      tagsAdd: e.tags ?? [],
    });
    if (e.seconds !== undefined) {
      const bytes = new Uint8Array(
        readFileSync(resolve(audio, `${e.n}-${e.seconds}-${e.kbps}.aac`)),
      );
      await call("PUT", `/api/v1/entries/${id(e.n)}/audio`, bytes, {
        "Content-Type": "audio/aac",
        "X-Content-SHA256": createHash("sha256").update(bytes).digest("hex"),
        "X-Duration-Ms": String(e.seconds * 1000),
      });
    }
    if (e.isTrashed)
      await call(
        "DELETE",
        `/api/v1/entries/${id(e.n)}?mutationId=${randomUUID()}`,
      );
  }
  for (const [name, color] of Object.entries(colors))
    await call("POST", "/api/v1/tags/color", { name, color });
}
console.log(
  `${base} is ready: sign in as ${account.username}, ${account.password}`,
);
