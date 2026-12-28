import obsidianmd from "eslint-plugin-obsidianmd";
import { defineConfig, globalIgnores } from "eslint/config";

import { typeChecked } from "./node_modules/simple-voice-diary/packages/eslint/type-checked.js";

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "scripts", "demo-vault", ".dev"]),
  ...obsidianmd.configs.recommended,
  // The diary's own rules, so that both are written alike.
  ...typeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.*"] },
      },
    },
  },
  {
    // The stand-in for Obsidian brings moment along, as Obsidian does.
    files: ["tests/obsidian.ts"],
    rules: {
      "import/no-extraneous-dependencies": "off",
      "@typescript-eslint/no-restricted-imports": "off",
    },
  },
]);
