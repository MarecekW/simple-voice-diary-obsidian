import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { alias } from "./scripts/shared.mjs";

export default defineConfig({
  resolve: {
    alias: {
      ...alias,
      obsidian: resolve(import.meta.dirname, "tests/obsidian.ts"),
    },
  },
  test: { setupFiles: ["tests/setup.ts"], include: ["tests/**/*.spec.ts"] },
});
