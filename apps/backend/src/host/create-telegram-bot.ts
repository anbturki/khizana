import type { Logger } from "@anbase/logger";
import type { HostDb } from "@khizana/db/host";
import type { TelegramLinkUseCases } from "../modules/identity-links/application/telegram-link-use-cases";
import { createPostgresRateLimiter } from "../modules/mcp/adapters/postgres-rate-limiter";
import { createTelegramBotApi, type HttpFetch } from "../modules/notify/adapters/telegram-bot-api";
import { createDrizzleChatAccounts } from "../modules/telegram-bot/adapters/drizzle-chat-accounts";
import {
  createRateWindowSeenUpdates,
  SEEN_UPDATE_WINDOW,
} from "../modules/telegram-bot/adapters/rate-window-seen-updates";
import { createTelegramChatReplies } from "../modules/telegram-bot/adapters/telegram-chat-replies";
import { createTelegramCommandRouter } from "../modules/telegram-bot/application/command-router";
import type { OperationCommands } from "../modules/telegram-bot/application/operation-commands";
import { telegramWebhookRoutes } from "../modules/telegram-bot/http/telegram-webhook-routes";
import type { HostEnv } from "./host-env";

export interface TelegramBotParts {
  readonly db: HostDb;
  readonly logger: Logger;
  readonly env: HostEnv;
  readonly clock: () => Date;
  readonly telegramLinks: Pick<TelegramLinkUseCases, "linkTelegram">;
  readonly commands: OperationCommands;
  readonly fetch: HttpFetch;
}

/** A bot answers only with both the token and the webhook secret. */
export function telegramBotConfigured(env: HostEnv): boolean {
  return env.telegramBotToken !== undefined && env.telegramWebhookSecret !== undefined;
}

/** Null without both the bot token and the webhook secret: nothing is mounted, so the path is 404. */
export function createTelegramBotRoutes(parts: TelegramBotParts) {
  const { telegramBotToken: botToken, telegramWebhookSecret: secret } = parts.env;
  if (botToken === undefined || secret === undefined) return null;
  const logger = parts.logger.child({ component: "telegram-bot" });
  const api = createTelegramBotApi({ botToken, fetch: parts.fetch, logger });
  const seenLimiter = createPostgresRateLimiter(parts.db, {
    ...SEEN_UPDATE_WINDOW,
    now: parts.clock,
  });
  const router = createTelegramCommandRouter({
    telegramLinks: parts.telegramLinks,
    accounts: createDrizzleChatAccounts(parts.db),
    replies: createTelegramChatReplies(api),
    seen: createRateWindowSeenUpdates(seenLimiter),
    commands: parts.commands,
    logger,
  });
  return telegramWebhookRoutes({ router, secret });
}
