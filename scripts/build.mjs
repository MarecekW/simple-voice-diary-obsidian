// Builds main.js and styles.css at the root, where Obsidian wants them:
//   node scripts/build.mjs [folder of a plugin in a vault to copy them to]
import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { alias, tokensFile } from "./shared.mjs";

const root = resolve(import.meta.dirname, "..");

const license = (file) => readFileSync(join(root, file), "utf8").trim();

await build({
  absWorkingDir: root,
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  bundle: true,
  format: "cjs",
  target: "es2022",
  external: ["obsidian"],
  alias,
  minifySyntax: true,
  // The licences ask to travel with the code.
  banner: {
    js: `/*\n${license("LICENSE")}\n\nWith openapi-fetch:\n\n${license("node_modules/openapi-fetch/LICENSE")}\n*/`,
  },
  logLevel: "warning",
});

// The diary's colours, under our own class: set for the page they would be Obsidian's too.
const { color, contrastPairs } = JSON.parse(readFileSync(tokensFile, "utf8"));
const kebab = (name) =>
  name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const source = readFileSync(join(root, "src/styles.css"), "utf8");
const isUsed = (name) =>
  name.startsWith("tag") || source.includes(`var(--svd-${kebab(name)})`);
const names = Object.keys(color).filter(isUsed);
const block = (selector, theme) =>
  `${selector} {\n${names.map((name) => `  --svd-${kebab(name)}: ${color[name][theme]};`).join("\n")}\n}\n`;
const tags = names
  .filter((name) => name.startsWith("tag"))
  .map((name) => {
    const isStrong = contrastPairs.some(
      ([text, on]) => on === name && text === "onTagStrong",
    );
    const light = isStrong
      ? `\n  --svd-text: ${color.onTagStrong.light};\n  --svd-faint: color-mix(in srgb, ${color.onTagStrong.light} 85%, transparent);`
      : "";
    const value = kebab(name).slice("tag-".length);
    return `.svd-card[data-color="${value}"],\n.svd-pill[data-color="${value}"] {\n  --svd-face: var(--svd-${kebab(name)});${light}\n}\n`;
  });
// After the first rule of the source, which sets what a card without a colour has.
const first = source.indexOf("}\n") + 2;
writeFileSync(
  join(root, "styles.css"),
  block(".svd", "light") +
    block(".theme-dark .svd", "dark") +
    source.slice(0, first) +
    tags.join("") +
    source.slice(first),
);

const [folder] = process.argv.slice(2);
if (folder !== undefined) {
  mkdirSync(folder, { recursive: true });
  for (const name of ["main.js", "styles.css", "manifest.json"])
    copyFileSync(join(root, name), join(folder, name));
}
