import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { Elysia } from "elysia";
import { CHATS } from "../../identity-links/testing/telegram-link-harness";
import { ACCOUNTS, type BotHarness, createBotHarness } from "../testing/bot-harness";
import { TELEGRAM_SECRET_HEADER, telegramWebhookRoutes } from "./telegram-webhook-routes";

const SECRET = "test_webhook-Secret_0123456789";
const PATH = SENT_LINKS.telegramWebhook.internal;
const OK = 200;
const UNAUTHORIZED = 401;
const UNPROCESSABLE = 422;
const logger = createLogger({ name: "telegram-webhook-test", level: "silent" });

function app(h: BotHarness) {
  return new Elysia()
    .use(errorPlugin(logger))
    .use(telegramWebhookRoutes({ router: h.router, secret: SECRET }));
}

function privateUpdate(updateId: number, text: string) {
  const length = text.indexOf(" ") === -1 ? text.length : text.indexOf(" ");
  return {
    update_id: updateId,
    message: {
      message_id: 7,
      date: 1_762_600_000,
      chat: { id: Number(CHATS.alice.chatId), type: "private", first_name: "Alice" },
      from: {
        id: Number(CHATS.alice.telegramUserId),
        is_bot: false,
        first_name: "Alice",
        username: CHATS.alice.username,
      },
      text,
      entities: [{ type: "bot_command", offset: 0, length }],
    },
  };
}

async function post(h: BotHarness, body: unknown, headers: Record<string, string> = {}) {
  const request = new Request(`http://api.test${PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return app(h).handle(request);
}

const withSecret = { [TELEGRAM_SECRET_HEADER]: SECRET };

describe("Telegram webhook route", () => {
  test("a missing or wrong secret is 401 and nothing is processed", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    const update = privateUpdate(1, `/link ${code}`);

    const attempts: Record<string, string>[] = [
      {},
      { [TELEGRAM_SECRET_HEADER]: `${SECRET}x` },
      { [TELEGRAM_SECRET_HEADER]: "" },
    ];
    for (const headers of attempts) {
      expect((await post(h, update, headers)).status).toBe(UNAUTHORIZED);
    }
    expect(h.replies.sent).toEqual([]);
    expect(h.logLines).toEqual([]);
    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).toBeNull();
  });

  test("the secret check runs before the body is validated", async () => {
    const h = createBotHarness();
    expect((await post(h, { nonsense: true })).status).toBe(UNAUTHORIZED);
    expect((await post(h, { nonsense: true }, withSecret)).status).toBe(UNPROCESSABLE);
  });

  test("the header name matches in any case", async () => {
    const h = createBotHarness();
    const response = await post(h, privateUpdate(2, "/help"), {
      "X-Telegram-Bot-Api-Secret-Token": SECRET,
    });
    expect(response.status).toBe(OK);
  });

  test("a private /link with the secret links the chat and answers 200", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);

    const response = await post(h, privateUpdate(3, `/link ${code}`), withSecret);

    expect(response.status).toBe(OK);
    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).toMatchObject({
      chatId: CHATS.alice.chatId,
      username: CHATS.alice.username,
    });
    expect(h.replies.sent).toHaveLength(1);
  });

  test("a group message and an update that is not a message answer 200 with no action", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    const inGroup = privateUpdate(4, `/link ${code}`);
    const group = {
      ...inGroup,
      message: { ...inGroup.message, chat: { id: -100, type: "group" } },
    };

    expect((await post(h, group, withSecret)).status).toBe(OK);
    expect((await post(h, { update_id: 5, edited_message: {} }, withSecret)).status).toBe(OK);
    expect(h.replies.sent).toEqual([]);
    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).toBeNull();
  });

  test("a redelivered update answers 200 and does nothing the second time", async () => {
    const h = createBotHarness();
    const update = privateUpdate(6, "/help");
    expect((await post(h, update, withSecret)).status).toBe(OK);
    expect((await post(h, update, withSecret)).status).toBe(OK);
    expect(h.replies.sent).toHaveLength(1);
  });
});
