import type { RateLimiterPort } from "@anbase/rate-limit";
import type { SeenUpdates } from "../application/bot-ports";

const KEY_PREFIX = "telegram_update";
const KEY_SEPARATOR = ":";

/**
 * The window the limiter given to `createRateWindowSeenUpdates` must count in. Telegram keeps an
 * undelivered update for 24 hours at most (core.telegram.org/bots/api#getting-updates).
 */
export const SEEN_UPDATE_WINDOW = { limit: 1, windowMs: 86_400_000 } as const;

/** One admit per update id: the first is allowed, every redelivery inside the window is not. */
export function createRateWindowSeenUpdates(limiter: RateLimiterPort): SeenUpdates {
  return {
    async firstSighting(updateId) {
      const result = await limiter.admit([KEY_PREFIX, updateId].join(KEY_SEPARATOR));
      return result.allowed;
    },
  };
}
