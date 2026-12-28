#!/usr/bin/env node
// The plugin's one version. `npm run version:bump` without arguments says how to use it;
// `check` is part of `npm run check`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const USAGE = `
Usage:
  npm run version:bump -- patch|minor|major [--min-obsidian=<x.y.z>]
  npm run version:bump -- set <x.y.z>       [--min-obsidian=<x.y.z>]
  npm run version:bump                      the version and every place it is written

  --min-obsidian  The oldest Obsidian this version works in. When the plugin calls something
                  an older one does not have. Older ones go on getting the version before.`;

const text = (file) => readFileSync(resolve(ROOT, file), "utf8");
const json = (file, read, change, label = file) => ({
  file,
  label,
  read: (source) => read(JSON.parse(source)),
  write: (source, value) => {
    const data = JSON.parse(source);
    change(data, value);
    return JSON.stringify(data, null, 2) + "\n";
  },
});

const PLACES = [
  json(
    "manifest.json",
    (data) => data.version,
    (data, value) => (data.version = value),
  ),
  json(
    "package.json",
    (data) => data.version,
    (data, value) => (data.version = value),
  ),
  json(
    "package-lock.json",
    (data) => data.version,
    (data, value) => (data.version = value),
  ),
  json(
    "package-lock.json",
    (data) => data.packages[""].version,
    (data, value) => (data.packages[""].version = value),
    "package-lock.json (packages)",
  ),
];
const readmeServer = /(server\*\*, version )(\d+\.\d+\.\d+)( or newer)/;
const serverBadge = /(badge\/Server-)(\d+\.\d+\.\d+)(%2B)/;
const textServer = /(needs server version )(\d+\.\d+\.\d+)( or newer)/;
/** The oldest server, said to people in two places. */
const SERVER = [
  ["README.md", readmeServer],
  ["README.md", serverBadge, "README.md's badge"],
  ["src/texts.ts", textServer],
].map(([file, regex, label = file]) => ({
  file,
  label: `${label} (server)`,
  read: (source) => source.match(regex)?.[2],
}));
// Sent to the server as the client's version: one below its minimum is shut out.
const carried = () =>
  JSON.parse(text("node_modules/simple-voice-diary/apps/server/package.json"))
    .version;

const README_MINIMUMS = {
  "README.md": /(It needs Obsidian )(\d+\.\d+\.\d+)( or newer)/,
};
const MINIMUM = [
  json(
    "manifest.json",
    (data) => data.minAppVersion,
    (data, value) => (data.minAppVersion = value),
    "manifest.json (minAppVersion)",
  ),
  // What Obsidian offers an older app: every version ever released stays in it, and no other.
  json(
    "versions.json",
    (data) => data[current()],
    (data, value) => (data[current()] = value),
  ),
  ...Object.entries(README_MINIMUMS).map(([label, regex]) => ({
    file: "README.md",
    label,
    read: (source) => source.match(regex)?.[2],
    write: (source, value) =>
      source.replace(
        regex,
        (_all, before, _old, after) => before + value + after,
      ),
  })),
];

const read = (place) => place.read(text(place.file));
const current = () => read(PLACES[0]);
const minimum = () => read(MINIMUM[0]);

function check() {
  const wrong = [];
  for (const [places, value] of [
    [PLACES, current()],
    [MINIMUM, minimum()],
    [SERVER, read(SERVER[0])],
  ]) {
    if (!SEMVER.test(value ?? ""))
      wrong.push(`${places[0].label}: "${value}" is not x.y.z`);
    for (const place of places)
      if (read(place) !== value)
        wrong.push(`${place.label}: ${read(place) ?? "missing"}, not ${value}`);
  }
  return wrong;
}

const git = (...args) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
// Asked of GitHub: it makes the tag, and this copy may not have fetched it.
const isReleased = (version) =>
  git("ls-remote", "origin", `refs/tags/${version}`).trim() !== "";
/** Merged is as good as released: the tag comes only when GitHub has built it. */
const isMerged = (version) => {
  git("fetch", "--quiet", "origin", "main");
  return (
    JSON.parse(git("show", "FETCH_HEAD:manifest.json")).version === version
  );
};

function set(version, minObsidian = minimum()) {
  for (const value of [version, minObsidian])
    if (!SEMVER.test(value ?? ""))
      throw new Error(`"${value ?? ""}" is not x.y.z${USAGE}`);
  if (isReleased(version)) throw new Error(`${version} is released already`);
  const replaced = current();
  // Before anything is written: without a connection nothing may change.
  const keepsReplaced = isReleased(replaced) || isMerged(replaced);
  console.log(`${replaced} → ${version}\n`);
  for (const [places, value] of [
    [PLACES, version],
    [MINIMUM, minObsidian],
  ])
    for (const place of places) {
      const old = read(place) ?? "new";
      writeFileSync(
        resolve(ROOT, place.file),
        place.write(text(place.file), value),
      );
      console.log(`  ✓ ${place.label} (${old} → ${value})`);
    }
  if (replaced !== version && !keepsReplaced) {
    const versions = JSON.parse(text("versions.json"));
    delete versions[replaced];
    writeFileSync(
      resolve(ROOT, "versions.json"),
      JSON.stringify(versions, null, 2) + "\n",
    );
    console.log(
      `  ✓ versions.json (${replaced} taken out: it was never released)`,
    );
  }
  const wrong = check();
  if (wrong.length > 0)
    throw new Error(`not all places changed:\n  ${wrong.join("\n  ")}`);
  console.log(`
Oldest Obsidian: ${minObsidian} (--min-obsidian=<x.y.z> changes it)
Oldest server:   ${read(SERVER[0])} (written by hand in README.md, its badge and src/texts.ts)
The diary's code it carries is ${carried()}: a server that asks for newer apps refuses the plugin.
Commit all of it together. Merged into main, it is released as ${version}.`);
}

function bump(kind, minObsidian) {
  const [, major, minor, patch] = current().match(SEMVER).map(Number);
  const next = {
    major: `${major + 1}.0.0`,
    minor: `${major}.${minor + 1}.0`,
    patch: `${major}.${minor}.${patch + 1}`,
  };
  set(next[kind], minObsidian);
}

const args = process.argv.slice(2);
const FLAG = "--min-obsidian=";
const minObsidian = args
  .find((arg) => arg.startsWith(FLAG))
  ?.slice(FLAG.length);
const [command, version, ...rest] = args.filter((arg) => !arg.startsWith(FLAG));
try {
  // npm 11 keeps a flag written before its `--` for itself, and the minimum would silently stay.
  if (
    process.env.npm_config_min_obsidian !== undefined &&
    minObsidian === undefined
  )
    throw new Error(
      `npm took ${FLAG} for itself: write "npm run version:bump -- … ${FLAG}<x.y.z>"`,
    );
  if (args.length === 0) {
    console.log(`Version ${current()}`);
    for (const place of PLACES) console.log(`  ${place.label}: ${read(place)}`);
    console.log(`Oldest Obsidian ${minimum()}`);
    for (const place of MINIMUM)
      console.log(`  ${place.label}: ${read(place)}`);
    console.log(USAGE);
  } else if (command === "check" && args.length === 1) {
    const wrong = check();
    if (wrong.length > 0)
      throw new Error(`the places do not agree:\n  ${wrong.join("\n  ")}`);
  } else if (command === "set" && rest.length === 0) set(version, minObsidian);
  else if (
    ["patch", "minor", "major"].includes(command) &&
    version === undefined
  )
    bump(command, minObsidian);
  else
    throw new Error(
      `say patch, minor, major or set <x.y.z>, not "${args.join(" ")}"${USAGE}`,
    );
} catch (error) {
  console.error(`version: ${error.message}`);
  process.exit(1);
}
