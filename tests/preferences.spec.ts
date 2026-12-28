import { describe, expect, it } from "vitest";

import { readPreferences } from "../src/preferences";

describe("how often to look for new voice notes", () => {
  it.each([
    [{}, 1],
    [{ checkEvery: 0 }, 0],
    [{ checkEvery: 15 }, 15],
    [{ checkEvery: 0.001 }, 1],
    [{ checkEvery: "5" }, 1],
  ])("%o", (kept, minutes) => {
    expect(readPreferences(kept).checkEvery).toBe(minutes);
  });
});
