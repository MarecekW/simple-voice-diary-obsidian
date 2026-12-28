// The diary's own code, which the plugin shares: where each name leads.
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const diary = resolve(root, "node_modules/simple-voice-diary");
export const alias = {
  "@repo/core": resolve(diary, "packages/core/src/index.ts"),
  "@repo/api-client": resolve(diary, "packages/api-client/src/index.ts"),
  "@diary/server.json": resolve(diary, "apps/server/package.json"),
};
export const tokensFile = resolve(diary, "packages/tokens/tokens.json");
