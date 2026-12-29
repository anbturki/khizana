import { ProviderFailureError, RateLimitedError } from "@anbase/errors";
import type { OutboundChannel, SendOutcome } from "@khizana/shared/host";
import { z } from "zod";
import type { ChannelSender, OutboundMessage } from "../core/channel-sender";
import {
  createTelegramBotApi,
  TELEGRAM_BOT_METHODS,
  type TelegramBotApiOptions,
} from "./telegram-bot-api";

export type TelegramSenderOptions = TelegramBotApiOptions;

export const TELEGRAM_CHANNEL = "telegram" satisfies OutboundChannel;
const OUTCOME = {
  sent: "sent",
  noAddress: "no_address",
  rejected: "rejected",
} as const satisfies Record<string, SendOutcome>;

export const TELEGRAM_PARSE_MODE = "HTML";
const MS_PER_SECOND = 1_000;

export const TELEGRAM_TEXT_MAX_CHARS = 4_096;
export const TELEGRAM_APP_NAME_MAX_CHARS = 64;
export const TELEGRAM_TITLE_MAX_CHARS = 256;
export const TRUNCATION_MARK = "...";
const LINE_BREAK = "\n";
const OPEN_LABEL = "Open Khizana";

const HTTP_STATUS = { badRequest: 400, forbidden: 403, tooManyRequests: 429 } as const;
// 403: the member blocked the bot. 400: the chat or the message is refused as sent. Neither
// changes on a retry.
const FINAL_STATUSES: ReadonlySet<number> = new Set([
  HTTP_STATUS.badRequest,
  HTTP_STATUS.forbidden,
]);

const TEXT_ESCAPES = /[&<>]/g;
const ATTRIBUTE_ESCAPES = /[&<>"]/g;
const HTML_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const rateLimitBody = z.object({
  parameters: z.object({ retry_after: z.number().int().nonnegative().optional() }).optional(),
});

interface SendMessageRequest {
  readonly chat_id: string;
  readonly text: string;
  readonly parse_mode: typeof TELEGRAM_PARSE_MODE;
  readonly link_preview_options: { readonly is_disabled: boolean };
}

const SEGMENT = { text: "text", bold: "bold", link: "link" } as const;
type Segment =
  | { readonly kind: typeof SEGMENT.text; readonly text: string }
  | { readonly kind: typeof SEGMENT.bold; readonly text: string }
  | { readonly kind: typeof SEGMENT.link; readonly text: string; readonly href: string };

const BLANK: Segment = { kind: SEGMENT.text, text: "" };

function entity(character: string): string {
  return HTML_ENTITIES[character] ?? character;
}

function escapeText(text: string): string {
  return text.replace(TEXT_ESCAPES, entity);
}

function escapeAttribute(value: string): string {
  return value.replace(ATTRIBUTE_ESCAPES, entity);
}

/** Cut at a code point, never inside a surrogate pair; the mark counts toward `max`. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const room = max - TRUNCATION_MARK.length;
  let kept = "";
  for (const codePoint of text) {
    if (kept.length + codePoint.length > room) break;
    kept += codePoint;
  }
  return kept + TRUNCATION_MARK;
}

function layout(message: OutboundMessage, app: string, title: string, body: string): Segment[] {
  const bodyBlock: Segment[] = body === "" ? [] : [BLANK, { kind: SEGMENT.text, text: body }];
  return [
    { kind: SEGMENT.text, text: app },
    { kind: SEGMENT.bold, text: title },
    ...bodyBlock,
    BLANK,
    { kind: SEGMENT.link, text: OPEN_LABEL, href: message.openUrl },
    { kind: SEGMENT.link, text: `Stop messages from ${app}`, href: message.unsubscribeUrl },
  ];
}

/** What Telegram counts toward the limit: the text after its tags and entities are parsed. */
function visibleLength(lines: readonly Segment[]): number {
  const text = lines.reduce((total, line) => total + line.text.length, 0);
  return text + (lines.length - 1) * LINE_BREAK.length;
}

function toHtml(line: Segment): string {
  switch (line.kind) {
    case SEGMENT.text:
      return escapeText(line.text);
    case SEGMENT.bold:
      return `<b>${escapeText(line.text)}</b>`;
    case SEGMENT.link:
      return `<a href="${escapeAttribute(line.href)}">${escapeText(line.text)}</a>`;
  }
}

/**
 * The app name and title are capped, then the body gets what is left of the 4096-character
 * limit, counted in UTF-16 code units, which is never fewer than the characters Telegram counts.
 */
export function renderTelegramText(message: OutboundMessage): string {
  const app = truncate(message.appName, TELEGRAM_APP_NAME_MAX_CHARS);
  const title = truncate(message.title, TELEGRAM_TITLE_MAX_CHARS);
  const withoutBody = visibleLength(layout(message, app, title, ""));
  const bodyBlockBreaks = 2 * LINE_BREAK.length;
  const body = truncate(message.body, TELEGRAM_TEXT_MAX_CHARS - withoutBody - bodyBlockBreaks);
  return layout(message, app, title, body).map(toHtml).join(LINE_BREAK);
}

async function retryAfterMs(response: Response): Promise<number | undefined> {
  const payload: unknown = await response.json().catch(() => null);
  const parsed = rateLimitBody.safeParse(payload);
  const seconds = parsed.success ? parsed.data.parameters?.retry_after : undefined;
  return seconds === undefined ? undefined : seconds * MS_PER_SECOND;
}

/**
 * The Telegram Bot API's `sendMessage`. A blocked bot or a refused message is final; flood
 * control and server or network failures throw so the run is retried.
 */
export function createTelegramSender(options: TelegramSenderOptions): ChannelSender {
  const { logger } = options;
  const api = createTelegramBotApi(options);

  async function outcomeOf(response: Response, notificationId: string): Promise<SendOutcome> {
    if (response.ok) return OUTCOME.sent;
    const status = response.status;
    if (FINAL_STATUSES.has(status)) {
      logger.warn({ notificationId, status }, "telegram refused the message");
      return OUTCOME.rejected;
    }
    if (status === HTTP_STATUS.tooManyRequests) {
      throw new RateLimitedError(await retryAfterMs(response));
    }
    throw new ProviderFailureError(`Telegram answered ${status}.`);
  }

  return {
    channel: TELEGRAM_CHANNEL,
    async send(message, recipient) {
      const chatId = recipient.addresses.telegram;
      if (chatId === undefined) return OUTCOME.noAddress;
      const request: SendMessageRequest = {
        chat_id: chatId,
        text: renderTelegramText(message),
        parse_mode: TELEGRAM_PARSE_MODE,
        link_preview_options: { is_disabled: true },
      };
      const response = await api.call(TELEGRAM_BOT_METHODS.sendMessage, request, {
        notificationId: message.notificationId,
      });
      return outcomeOf(response, message.notificationId);
    },
  };
}
