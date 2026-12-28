// The files Obsidian needs of a release.
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const missing = ["main.js", "styles.css", "LICENSE", "README.md"].filter(
  (name) => !existsSync(resolve(root, name)),
);
for (const name of missing) console.error(`${name} is missing`);
process.exit(missing.length === 0 ? 0 : 1);
