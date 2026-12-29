import type { RateLimiterPort } from "@anbase/rate-limit";
import { type HostDbExecutor, rateLimitWindow } from "@khizana/db/host";
import { and, eq, sql } from "drizzle-orm";

export interface PostgresRateLimiterOptions {
  readonly limit: number;
  readonly windowMs: number;
  readonly now?: () => Date;
}

const MIN_RETRY_AFTER_MS = 1;

export type BatchAdmission =
  | { readonly allowed: true; readonly windowStart: Date }
  | { readonly allowed: false; readonly retryAfterMs: number };

/** Admits `amount` at once or none of it, and gives back what a failed action never used. */
export interface BatchRateLimiter {
  admitMany(key: string, amount: number): Promise<BatchAdmission>;
  /** Only while the window the amount was admitted in is still the current one. */
  refund(key: string, amount: number, windowStart: Date): Promise<void>;
}

/**
 * anbase's fixed window (`@anbase/rate-limit`), kept in Postgres so every Worker isolate counts
 * against one window. One upsert per admit: the row lock makes concurrent admits count once each.
 * A blocked admit stops counting at `limit + 1` and never moves the window.
 */
export function createPostgresRateLimiter(
  exec: HostDbExecutor,
  options: PostgresRateLimiterOptions,
): RateLimiterPort & BatchRateLimiter {
  const now = options.now ?? (() => new Date());
  const blockedCount = options.limit + 1;

  function retryAfter(windowStart: Date, at: Date): number {
    const windowEnd = windowStart.getTime() + options.windowMs;
    return Math.max(windowEnd - at.getTime(), MIN_RETRY_AFTER_MS);
  }

  return {
    kind: "drizzle-postgres",
    async admitMany(key, amount) {
      const at = now();
      if (amount > options.limit) return { allowed: false, retryAfterMs: options.windowMs };
      const expiredAtOrBefore = new Date(at.getTime() - options.windowMs);
      const start = rateLimitWindow.windowStart;
      const expired = sql`${start} <= ${sql.param(expiredAtOrBefore, start)}`;
      const [row] = await exec
        .insert(rateLimitWindow)
        .values({ key, windowStart: at, count: amount })
        .onConflictDoUpdate({
          target: rateLimitWindow.key,
          set: {
            windowStart: sql`case when ${expired} then ${sql.param(at, start)} else ${start} end`,
            count: sql`case when ${expired} then ${amount} else ${rateLimitWindow.count} + ${amount} end`,
          },
          setWhere: sql`${expired} or ${rateLimitWindow.count} + ${amount} <= ${options.limit}`,
        })
        .returning({ windowStart: rateLimitWindow.windowStart });
      if (row !== undefined) return { allowed: true, windowStart: row.windowStart };
      const [held] = await exec
        .select({ windowStart: rateLimitWindow.windowStart })
        .from(rateLimitWindow)
        .where(eq(rateLimitWindow.key, key));
      return { allowed: false, retryAfterMs: retryAfter(held?.windowStart ?? at, at) };
    },

    async refund(key, amount, windowStart) {
      await exec
        .update(rateLimitWindow)
        .set({ count: sql`greatest(${rateLimitWindow.count} - ${amount}, 0)` })
        .where(and(eq(rateLimitWindow.key, key), eq(rateLimitWindow.windowStart, windowStart)));
    },

    async admit(key) {
      const at = now();
      const expiredAtOrBefore = new Date(at.getTime() - options.windowMs);
      const start = rateLimitWindow.windowStart;
      const expired = sql`${start} <= ${sql.param(expiredAtOrBefore, start)}`;
      const [row] = await exec
        .insert(rateLimitWindow)
        .values({ key, windowStart: at, count: 1 })
        .onConflictDoUpdate({
          target: rateLimitWindow.key,
          set: {
            windowStart: sql`case when ${expired} then ${sql.param(at, start)} else ${start} end`,
            count: sql`case when ${expired} then 1 else least(${rateLimitWindow.count} + 1, ${blockedCount}) end`,
          },
        })
        .returning({ windowStart: rateLimitWindow.windowStart, count: rateLimitWindow.count });
      if (row === undefined) throw new Error("rate limit upsert returned no row");
      if (row.count <= options.limit) return { allowed: true };
      const windowEnd = row.windowStart.getTime() + options.windowMs;
      return {
        allowed: false,
        retryAfterMs: Math.max(windowEnd - at.getTime(), MIN_RETRY_AFTER_MS),
      };
    },

    async reset(key) {
      await exec.delete(rateLimitWindow).where(eq(rateLimitWindow.key, key));
    },
  };
}
