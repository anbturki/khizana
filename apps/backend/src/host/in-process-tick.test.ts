import { describe, expect, mock, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { startInProcessTick } from "./in-process-tick";

const logger = createLogger({ name: "tick-test", level: "silent" });
const NOW = new Date("2026-09-28T10:00:00.000Z");
const INTERVAL_MS = 5;

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("startInProcessTick", () => {
  test("ticks on its interval with the clock's time until stopped", async () => {
    const tick = mock(async (_now: Date) => {});
    const stop = startInProcessTick({
      runtime: { tick },
      clock: () => NOW,
      logger,
      intervalMs: INTERVAL_MS,
    });
    await waitFor(INTERVAL_MS * 6);
    stop();
    const ticked = tick.mock.calls.length;
    expect(ticked).toBeGreaterThan(1);
    expect(tick.mock.calls[0]?.[0]).toEqual(NOW);

    await waitFor(INTERVAL_MS * 4);
    expect(tick.mock.calls.length).toBe(ticked);
  });

  test("a failing tick is logged and the next one still runs", async () => {
    const tick = mock(async () => Promise.reject(new Error("phase failed")));
    const stop = startInProcessTick({
      runtime: { tick },
      clock: () => NOW,
      logger,
      intervalMs: INTERVAL_MS,
    });
    await waitFor(INTERVAL_MS * 6);
    stop();
    expect(tick.mock.calls.length).toBeGreaterThan(1);
  });

  test("a slow tick is never overlapped by the next", async () => {
    let running = 0;
    let most = 0;
    const tick = mock(async () => {
      running += 1;
      most = Math.max(most, running);
      await waitFor(INTERVAL_MS * 4);
      running -= 1;
    });
    const stop = startInProcessTick({
      runtime: { tick },
      clock: () => NOW,
      logger,
      intervalMs: INTERVAL_MS,
    });
    await waitFor(INTERVAL_MS * 12);
    stop();
    expect(most).toBe(1);
  });
});
