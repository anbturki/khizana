import { loadEnv } from "@anbase/env";
import { createLogger } from "@anbase/logger";
import { HOST_ENV_KEYS } from "@khizana/shared/host";
import { publishedUrl, SENT_LINKS } from "@khizana/shared/sent-links";
import { z } from "zod";
import { telegramWebhookSecret } from "../host/host-env";
import {
  createTelegramBotApi,
  type HttpFetch,
  TELEGRAM_BOT_METHODS,
} from "../modules/notify/adapters/telegram-bot-api";

// Registers the host's webhook with Telegram (core.telegram.org/bots/api#setwebhook).
// Owner setup: `bun run telegram:set-webhook -- --dry-run` first, then without the flag.

export const ALLOWED_UPDATES = ["message"] as const;
export const DRY_RUN_FLAG = "--dry-run";
const EXIT = { ok: 0, failed: 1 } as const;
const HTTPS = /^https$/;

const scriptEnvSchema = z.object({
  [HOST_ENV_KEYS.telegramBotToken]: z.string().trim().min(1),
  [HOST_ENV_KEYS.telegramWebhookSecret]: telegramWebhookSecret,
  [HOST_ENV_KEYS.webAppUrl]: z.url({ protocol: HTTPS }),
});

const answerSchema = z
  .object({ ok: z.boolean(), description: z.string().optional() })
  .catch({ ok: false });

export interface SetWebhookRequest {
  readonly url: string;
  readonly secret_token: string;
  readonly allowed_updates: readonly string[];
  readonly drop_pending_updates: boolean;
}

export interface SetWebhookRun {
  readonly env: Record<string, string | undefined>;
  readonly dryRun: boolean;
  readonly fetch: HttpFetch;
  /** Every line the run prints; never the token or the secret. */
  readonly write: (line: string) => void;
}

export function webhookUrl(webAppUrl: string): string {
  const origin = new URL(webAppUrl).origin;
  return publishedUrl("telegramWebhook", SENT_LINKS.telegramWebhook.internal, origin);
}

function summary(request: SetWebhookRequest): readonly string[] {
  return [
    `url: ${request.url}`,
    `allowed_updates: ${request.allowed_updates.join(",")}`,
    `drop_pending_updates: ${request.drop_pending_updates}`,
    `secret_token: set, ${request.secret_token.length} characters`,
  ];
}

/** Returns the exit code. */
export async function runSetWebhook(run: SetWebhookRun): Promise<number> {
  const env = loadEnv(scriptEnvSchema, run.env);
  const request: SetWebhookRequest = {
    url: webhookUrl(env[HOST_ENV_KEYS.webAppUrl]),
    secret_token: env[HOST_ENV_KEYS.telegramWebhookSecret],
    allowed_updates: ALLOWED_UPDATES,
    drop_pending_updates: false,
  };
  for (const line of summary(request)) run.write(line);
  if (run.dryRun) {
    run.write("dry run: Telegram was not called");
    return EXIT.ok;
  }

  const logger = createLogger({ name: "telegram-set-webhook" });
  const botToken = env[HOST_ENV_KEYS.telegramBotToken];
  const api = createTelegramBotApi({ botToken, fetch: run.fetch, logger });
  const response = await api.call(TELEGRAM_BOT_METHODS.setWebhook, request, {});
  const answer = answerSchema.parse(await response.json().catch(() => null));
  run.write(`Telegram answered ${response.status}: ${answer.description ?? ""}`);
  return response.ok && answer.ok ? EXIT.ok : EXIT.failed;
}

if (import.meta.main) {
  const code = await runSetWebhook({
    env: process.env,
    dryRun: process.argv.includes(DRY_RUN_FLAG),
    fetch: (url, init) => fetch(url, init),
    write: (line) => process.stdout.write(`${line}\n`),
  });
  process.exit(code);
}
