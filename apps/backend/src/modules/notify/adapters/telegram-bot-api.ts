import { ProviderFailureError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";

export type HttpFetch = (url: string, init: RequestInit) => Promise<Response>;

export const TELEGRAM_API_ORIGIN = "https://api.telegram.org";
export const TELEGRAM_BOT_METHODS = {
  sendMessage: "sendMessage",
  setWebhook: "setWebhook",
} as const;
export type TelegramBotMethod = (typeof TELEGRAM_BOT_METHODS)[keyof typeof TELEGRAM_BOT_METHODS];

const REQUEST_TIMEOUT_MS = 10_000;
const JSON_CONTENT_TYPE = "application/json";

/** Names only, never the request: these fields go to the log when a request does not complete. */
export type TelegramLogFields = Readonly<Record<string, string | number>>;

export interface TelegramBotApiOptions {
  /** The `TELEGRAM_BOT_TOKEN` secret; it is part of every request URL, so URLs are never logged. */
  readonly botToken: string;
  readonly fetch: HttpFetch;
  readonly logger: Logger;
}

export interface TelegramBotApi {
  /** The raw answer; throws ProviderFailureError when no answer arrived. */
  call(method: TelegramBotMethod, body: object, logFields: TelegramLogFields): Promise<Response>;
}

export function createTelegramBotApi(options: TelegramBotApiOptions): TelegramBotApi {
  const { fetch, logger } = options;
  const base = `${TELEGRAM_API_ORIGIN}/bot${options.botToken}`;

  return {
    async call(method, body, logFields) {
      try {
        return await fetch(`${base}/${method}`, {
          method: "POST",
          headers: { "content-type": JSON_CONTENT_TYPE },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        // A runtime's network error can repeat the request URL, which holds the bot token.
        const kind = error instanceof Error ? error.name : typeof error;
        logger.warn({ ...logFields, method, kind }, "telegram request did not complete");
        throw new ProviderFailureError("The Telegram request did not complete.");
      }
    },
  };
}
