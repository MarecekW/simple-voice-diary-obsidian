import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Telling } from "../src/telling";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("says only work that takes long, and until it is done", async () => {
  const drawn = vi.fn();
  const telling = new Telling(drawn);
  await telling.during("Working", Promise.resolve());
  await vi.advanceTimersByTimeAsync(1000);
  expect(drawn).not.toHaveBeenCalled();
  let done = (): void => undefined;
  const work = telling.during(
    "Working",
    new Promise<void>((resolve) => (done = resolve)),
  );
  await vi.advanceTimersByTimeAsync(500);
  expect(telling.text).toBe("Working");
  done();
  await work;
  expect(telling.text).toBeNull();
});

it("keeps the message of the later of two", async () => {
  const telling = new Telling(() => undefined);
  let done = (): void => undefined;
  const first = telling.during(
    "First",
    new Promise<void>((resolve) => (done = resolve)),
  );
  void telling.during("Second", new Promise(() => undefined));
  done();
  await first;
  await vi.advanceTimersByTimeAsync(500);
  expect(telling.text).toBe("Second");
});

it("says a result for a while", async () => {
  const telling = new Telling(() => undefined);
  telling.briefly("Done");
  expect(telling.text).toBe("Done");
  await vi.advanceTimersByTimeAsync(5000);
  expect(telling.text).toBeNull();
});
