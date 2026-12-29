import { describe, expect, test } from "bun:test";
import type { HostDbExecutor } from "@khizana/db/host";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { createPostgresRateLimiter } from "./postgres-rate-limiter";

const WINDOW_MS = 60_000;
const LIMIT = 2;

function limiterAt(exec: HostDbExecutor) {
  let t = Date.UTC(2026, 8, 27, 12, 0, 0);
  const limiter = createPostgresRateLimiter(exec, {
    limit: LIMIT,
    windowMs: WINDOW_MS,
    now: () => new Date(t),
  });
  return {
    limiter,
    advance(ms: number) {
      t += ms;
    },
  };
}

describe("the Postgres fixed-window rate limiter", () => {
  test("admits up to the limit, then blocks until the window ends", async () => {
    await inRolledBackTransaction(async (exec) => {
      const { limiter, advance } = limiterAt(exec);
      expect(await limiter.admit("k")).toEqual({ allowed: true });
      expect(await limiter.admit("k")).toEqual({ allowed: true });
      expect(await limiter.admit("k")).toEqual({ allowed: false, retryAfterMs: WINDOW_MS });

      advance(20_000);
      expect(await limiter.admit("k")).toEqual({ allowed: false, retryAfterMs: 40_000 });
      advance(40_000);
      expect(await limiter.admit("k")).toEqual({ allowed: true });
    });
  });

  test("blocked calls do not extend the window", async () => {
    await inRolledBackTransaction(async (exec) => {
      const { limiter, advance } = limiterAt(exec);
      for (let call = 0; call < LIMIT; call++) await limiter.admit("k");
      for (let call = 0; call < 5; call++) {
        advance(1_000);
        await limiter.admit("k");
      }
      advance(WINDOW_MS - 5_000);
      expect(await limiter.admit("k")).toEqual({ allowed: true });
    });
  });

  test("keys are independent, and reset starts a new window", async () => {
    await inRolledBackTransaction(async (exec) => {
      const { limiter } = limiterAt(exec);
      for (let call = 0; call < LIMIT; call++) await limiter.admit("a");
      expect((await limiter.admit("a")).allowed).toBe(false);
      expect(await limiter.admit("b")).toEqual({ allowed: true });

      await limiter.reset("a");
      expect(await limiter.admit("a")).toEqual({ allowed: true });
    });
  });
});
