import { describe, expect, test } from "bun:test";
import { telegramLink } from "@khizana/db/host";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  createRecordingTelegram,
  TEST_BOT_TOKEN,
} from "../modules/notify/testing/recording-telegram";
import { TELEGRAM_SECRET_HEADER } from "../modules/telegram-bot/http/telegram-webhook-routes";
import { type HostHarness, withHost } from "./testing/host-harness";

const SECRET = "host_webhook-secret_42";
const PATH = SENT_LINKS.telegramWebhook.internal;
const CHAT_ID = 777_000_111;
const OK = 200;
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const issuedCode = z.object({ code: z.string() });

function update(updateId: number, text: string) {
  const length = text.indexOf(" ") === -1 ? text.length : text.indexOf(" ");
  return {
    update_id: updateId,
    message: {
      message_id: 1,
      date: 1_762_600_000,
      chat: { id: CHAT_ID, type: "private" },
      from: { id: CHAT_ID, is_bot: false, first_name: "O", username: "owner_tg" },
      text,
      entities: [{ type: "bot_command", offset: 0, length }],
    },
  };
}

function postUpdate(h: HostHarness, body: unknown, secret: string | null = SECRET) {
  const headers = new Headers({ "content-type": "application/json" });
  if (secret !== null) headers.set(TELEGRAM_SECRET_HEADER, secret);
  return h.fetch(PATH, { method: "POST", headers, body: JSON.stringify(body) });
}

const configured = { telegramBotToken: TEST_BOT_TOKEN, telegramWebhookSecret: SECRET };

describe("Telegram webhook in the host", () => {
  test("without a webhook secret the path is not mounted", async () => {
    await withHost({ apps: [], env: { telegramBotToken: TEST_BOT_TOKEN } }, async (h) => {
      expect((await postUpdate(h, update(1, "/help"))).status).toBe(NOT_FOUND);
    });
  });

  test("without a bot token the path is not mounted either", async () => {
    await withHost({ apps: [], env: { telegramWebhookSecret: SECRET } }, async (h) => {
      expect((await postUpdate(h, update(1, "/help"))).status).toBe(NOT_FOUND);
    });
  });

  test("a code issued on the web links the chat through the webhook, once", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: [], env: configured, telegramFetch: telegram.fetch }, async (h) => {
      const issued = await h.call("POST", "/api/me/telegram_link/codes", { as: h.users.owner });
      const { code } = issuedCode.parse(issued.body);
      const linking = update(10, `/link ${code}`);

      expect((await postUpdate(h, linking, null)).status).toBe(UNAUTHORIZED);
      expect((await postUpdate(h, linking)).status).toBe(OK);
      expect((await postUpdate(h, linking)).status).toBe(OK);

      const rows = await h.db
        .select()
        .from(telegramLink)
        .where(eq(telegramLink.userId, h.users.owner));
      expect(rows).toMatchObject([{ chatId: String(CHAT_ID), username: "owner_tg" }]);
      expect(telegram.requests).toHaveLength(1);
      expect(telegram.requests[0]?.body).toMatchObject({ chat_id: String(CHAT_ID) });
      expect(telegram.requests[0]?.body.text).toContain("Khizana account: owner.");
    });
  });

  test("the secret check does not reach any other route", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: [], env: configured, telegramFetch: telegram.fetch }, async (h) => {
      const status = await h.call("GET", "/api/me/telegram_link", { as: h.users.owner });
      expect(status.status).toBe(OK);
    });
  });
});
