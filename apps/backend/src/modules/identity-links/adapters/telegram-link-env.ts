import { blankAsUnset, loadEnv } from "@anbase/env";
import { TELEGRAM_LINK_ENV_KEYS } from "@khizana/shared/host";
import { z } from "zod";

// 5-32 Latin letters, digits and underscores, ending in "bot" (core.telegram.org/bots/features#botfather).
const BOT_USERNAME = /^[A-Za-z0-9_]{2,29}bot$/i;

export interface TelegramLinkEnv {
  /** Unset: issued codes carry no deep link, and the member sends `/link <code>` to the bot. */
  readonly botUsername: string | null;
}

const telegramLinkEnvSchema = z.object({
  [TELEGRAM_LINK_ENV_KEYS.botUsername]: blankAsUnset(z.string().regex(BOT_USERNAME)),
});

/** Throws a ConfigError naming the bad key, never its value. */
export function loadTelegramLinkEnv(env: Record<string, string | undefined>): TelegramLinkEnv {
  const parsed = loadEnv(telegramLinkEnvSchema, env);
  return { botUsername: parsed[TELEGRAM_LINK_ENV_KEYS.botUsername] ?? null };
}
