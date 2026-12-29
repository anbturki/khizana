import { describe, expect, test } from "bun:test";
import { mapWithLimit } from "./map-with-limit";

describe("mapWithLimit", () => {
  test("runs at most `limit` at once and keeps the order", async () => {
    let running = 0;
    let peak = 0;
    const results = await mapWithLimit([5, 1, 4, 2, 3, 0], 2, async (ms) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, ms));
      running -= 1;
      return ms * 10;
    });
    expect(results).toEqual([50, 10, 40, 20, 30, 0]);
    expect(peak).toBe(2);
  });

  test("an empty list does no work", async () => {
    expect(await mapWithLimit([], 4, async () => 1)).toEqual([]);
  });
});
