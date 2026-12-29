import { describe, expect, test } from "bun:test";
import { ProviderFailureError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import { createTelegramBotApi, TELEGRAM_API_ORIGIN } from "../../notify/adapters/telegram-bot-api";
import { TELEGRAM_TEXT_MAX_CHARS } from "../../notify/adapters/telegram-sender";
import {
  createRecordingTelegram,
  TEST_BOT_TOKEN,
  telegramErrorBody,
} from "../../notify/testing/recording-telegram";
import { createTelegramChatReplies } from "./telegram-chat-replies";

const CHAT_ID = "4242";
const FORBIDDEN = 403;

function build() {
  const lines: string[] = [];
  const logger = createLogger({
    name: "chat-replies-test",
    level: "debug",
    destination: { write: (line: string) => lines.push(line) },
  });
  const provider = createRecordingTelegram();
  const api = createTelegramBotApi({ botToken: TEST_BOT_TOKEN, fetch: provider.fetch, logger });
  return { replies: createTelegramChatReplies(api), provider, lines };
}

describe("Telegram chat replies", () => {
  test("sends plain text, so markup in a name is shown as typed", async () => {
    const { replies, provider } = build();
    await replies.send(CHAT_ID, "Linked to <b>Sam & co</b>");

    const [request] = provider.requests;
    expect(request?.url).toBe(`${TELEGRAM_API_ORIGIN}/bot${TEST_BOT_TOKEN}/sendMessage`);
    expect(request?.body).toEqual({
      chat_id: CHAT_ID,
      text: "Linked to <b>Sam & co</b>",
      link_preview_options: { is_disabled: true },
    });
  });

  test("a text over Telegram's limit is cut to fit", async () => {
    const { replies, provider } = build();
    await replies.send(CHAT_ID, "x".repeat(TELEGRAM_TEXT_MAX_CHARS + 10));
    expect(provider.requests[0]?.body.text).toHaveLength(TELEGRAM_TEXT_MAX_CHARS);
  });

  test("a refused reply throws", async () => {
    const { replies, provider } = build();
    provider.respondNext(FORBIDDEN, telegramErrorBody(FORBIDDEN));
    await expect(replies.send(CHAT_ID, "hi")).rejects.toBeInstanceOf(ProviderFailureError);
  });

  test("a network failure never logs the token", async () => {
    const { replies, provider, lines } = build();
    provider.throwNext(new TypeError(`fetch failed: ${TELEGRAM_API_ORIGIN}/bot${TEST_BOT_TOKEN}`));
    await expect(replies.send(CHAT_ID, "hi")).rejects.toBeInstanceOf(ProviderFailureError);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).not.toContain(TEST_BOT_TOKEN);
  });
});
