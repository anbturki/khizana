import { createHash, timingSafeEqual } from "node:crypto";
import { requestIdPlugin } from "@anbase/elysia";
import { UnauthenticatedError } from "@anbase/errors";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { Elysia } from "elysia";
import { z } from "zod";
import type { TelegramCommandRouter } from "../application/command-router";
import type { InboundUpdate } from "../application/inbound-update";

/** Header names are case-insensitive, and `Headers.get` matches them that way. */
export const TELEGRAM_SECRET_HEADER = "x-telegram-bot-api-secret-token";
const SECRET_DIGEST = "sha256";
const HTTP_OK = 200;

// Only what the router reads, and lenient on everything else: a 4xx makes Telegram redeliver.
const entitySchema = z.object({
  type: z.string(),
  offset: z.number().int().nonnegative(),
  length: z.number().int().nonnegative(),
});
const updateSchema = z.object({
  update_id: z.number().int().nonnegative(),
  message: z
    .object({
      chat: z.object({ id: z.number().int(), type: z.string() }),
      from: z.object({ id: z.number().int(), username: z.string().optional() }).optional(),
      text: z.string().optional(),
      entities: z.array(entitySchema).optional(),
    })
    .optional(),
});
type TelegramUpdate = z.infer<typeof updateSchema>;

function toInboundUpdate(update: TelegramUpdate): InboundUpdate {
  const { message } = update;
  if (message === undefined) return { updateId: update.update_id, message: null };
  const sender =
    message.from === undefined
      ? null
      : { telegramUserId: String(message.from.id), username: message.from.username ?? null };
  return {
    updateId: update.update_id,
    message: {
      chatId: String(message.chat.id),
      chatType: message.chat.type,
      sender,
      text: message.text ?? null,
      entities: message.entities ?? [],
    },
  };
}

function digest(value: string): Buffer {
  return createHash(SECRET_DIGEST).update(value).digest();
}

export interface TelegramWebhookRoutesDeps {
  readonly router: Pick<TelegramCommandRouter, "handleUpdate">;
  /** The `TELEGRAM_WEBHOOK_SECRET` given to setWebhook as `secret_token`. */
  readonly secret: string;
}

/**
 * Telegram's webhook. The secret header is the only authority; it is checked before the body is
 * validated, and compared as fixed-length digests so the time taken says nothing about it.
 */
export function telegramWebhookRoutes(deps: TelegramWebhookRoutesDeps) {
  const expected = digest(deps.secret);

  function presentsSecret(request: Request): boolean {
    const presented = request.headers.get(TELEGRAM_SECRET_HEADER);
    if (presented === null) return false;
    return timingSafeEqual(digest(presented), expected);
  }

  return new Elysia()
    .use(requestIdPlugin)
    .onTransform(({ request }) => {
      if (!presentsSecret(request)) throw new UnauthenticatedError();
    })
    .post(
      SENT_LINKS.telegramWebhook.internal,
      async ({ body, requestId, set }) => {
        await deps.router.handleUpdate(toInboundUpdate(body), requestId);
        set.status = HTTP_OK;
      },
      { body: updateSchema },
    );
}
