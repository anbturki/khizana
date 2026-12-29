import { z } from "zod";
import type { HttpFetch } from "../adapters/telegram-bot-api";
import { TELEGRAM_PARSE_MODE } from "../adapters/telegram-sender";
import type { ChannelProvider } from "../core/channel-sender.contract";

export const TEST_BOT_TOKEN = "123456:test-bot-token";

const OK = 200;
const FORBIDDEN = 403;
const SERVICE_UNAVAILABLE = 503;
const JSON_HEADERS = { "content-type": "application/json" };
const POST = "POST";

const sendMessageBody = z.object({
  chat_id: z.string(),
  text: z.string(),
  parse_mode: z.literal(TELEGRAM_PARSE_MODE).optional(),
  link_preview_options: z.object({ is_disabled: z.boolean() }).optional(),
});
export type RecordedSendMessage = z.infer<typeof sendMessageBody>;

export interface RecordedRequest {
  readonly url: string;
  readonly body: RecordedSendMessage;
}

const REPLY_KINDS = { respond: "respond", throw: "throw" } as const;
type Reply =
  | { readonly kind: typeof REPLY_KINDS.respond; readonly status: number; readonly body: unknown }
  | { readonly kind: typeof REPLY_KINDS.throw; readonly error: Error };

export interface RecordingTelegram extends ChannelProvider {
  readonly fetch: HttpFetch;
  /** Every request, answered or not. */
  readonly requests: readonly RecordedRequest[];
  respondNext(status: number, body: unknown): void;
  throwNext(error: Error): void;
}

/** The Bot API error shape; tests branch on nothing in `description`. */
export function telegramErrorBody(status: number, parameters?: Readonly<Record<string, number>>) {
  return { ok: false, error_code: status, description: "opaque", parameters };
}

function readBody(init: RequestInit): RecordedSendMessage {
  if (typeof init.body !== "string") throw new Error("The Telegram request had no JSON body.");
  return sendMessageBody.parse(JSON.parse(init.body));
}

/** The Bot API's `sendMessage`, recorded; it answers 200 unless told otherwise. */
export function createRecordingTelegram(): RecordingTelegram {
  const requests: RecordedRequest[] = [];
  let next: Reply | null = null;
  let delivered = 0;

  const fetch: HttpFetch = async (url, init) => {
    if (init.method !== POST) throw new Error(`Expected a POST, got ${init.method}.`);
    requests.push({ url, body: readBody(init) });
    const reply = next;
    next = null;
    if (reply?.kind === REPLY_KINDS.throw) throw reply.error;
    const status = reply?.status ?? OK;
    const body = reply?.body ?? { ok: true, result: { message_id: requests.length } };
    if (status === OK) delivered += 1;
    return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
  };

  return {
    fetch,
    get requests() {
      return [...requests];
    },
    get delivered() {
      return delivered;
    },
    rejectNext() {
      next = { kind: REPLY_KINDS.respond, status: FORBIDDEN, body: telegramErrorBody(FORBIDDEN) };
    },
    failNext() {
      const body = telegramErrorBody(SERVICE_UNAVAILABLE);
      next = { kind: REPLY_KINDS.respond, status: SERVICE_UNAVAILABLE, body };
    },
    respondNext(status, body) {
      next = { kind: REPLY_KINDS.respond, status, body };
    },
    throwNext(error) {
      next = { kind: REPLY_KINDS.throw, error };
    },
  };
}
