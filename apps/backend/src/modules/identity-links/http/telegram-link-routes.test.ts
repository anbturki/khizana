import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { TELEGRAM_LINK_LIMITS, TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { Elysia } from "elysia";
import type { ActorResolver } from "../../shared/call-context";
import { userActor } from "../../shared/testing/call-context";
import {
  BOT_USERNAME,
  CHATS,
  createTelegramLinkHarness,
  TELEGRAM_HARNESS_START,
  type TelegramLinkHarness,
} from "../testing/telegram-link-harness";
import { telegramLinkRoutes } from "./telegram-link-routes";

const USER_HEADER = "x-test-user";
const ALICE = "user-alice";
const BOB = "user-bob";
const BASE = "/api/me/telegram_link";
const logger = createLogger({ name: "telegram-link-routes-test", level: "silent" });

const resolveActor: ActorResolver = async (request) => {
  const userId = request.headers.get(USER_HEADER);
  return userId === null ? null : userActor(userId);
};

function app(h: TelegramLinkHarness) {
  return new Elysia()
    .use(errorPlugin(logger))
    .use(
      telegramLinkRoutes({ telegramLinks: h.useCases, caller: { resolveActor, source: "web" } }),
    );
}

async function call(h: TelegramLinkHarness, method: string, path: string, as?: string) {
  const headers = new Headers();
  if (as !== undefined) headers.set(USER_HEADER, as);
  const response = await app(h).handle(new Request(`http://api.test${path}`, { method, headers }));
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text === "" ? null : JSON.parse(text),
  };
}

describe("telegram link routes", () => {
  test.each([
    ["GET", BASE],
    ["POST", `${BASE}/codes`],
    ["DELETE", BASE],
  ])("%s %s without a session is 401", async (method, path) => {
    const h = createTelegramLinkHarness();
    expect((await call(h, method, path)).status).toBe(401);
  });

  test("issuing returns the code once, uncached, with its deep link", async () => {
    const h = createTelegramLinkHarness();
    const result = await call(h, "POST", `${BASE}/codes`, ALICE);

    expect(result.status).toBe(201);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(result.body.deepLink).toBe(`https://t.me/${BOT_USERNAME}?start=${result.body.code}`);
    expect(result.body.expiresAt).toBe(
      new Date(TELEGRAM_HARNESS_START.getTime() + TELEGRAM_LINK_LIMITS.codeTtlMs).toISOString(),
    );
  });

  test("issuing past the limit is 429", async () => {
    const h = createTelegramLinkHarness();
    for (let i = 0; i < TELEGRAM_LINK_LIMITS.issuesPerWindow; i += 1) {
      await call(h, "POST", `${BASE}/codes`, ALICE);
    }
    expect((await call(h, "POST", `${BASE}/codes`, ALICE)).status).toBe(429);
  });

  test("status reads the caller's own link only, and DELETE removes it", async () => {
    const h = createTelegramLinkHarness();
    const issued = await call(h, "POST", `${BASE}/codes`, ALICE);
    await h.useCases.linkTelegram(h.attempt(issued.body.code));

    expect((await call(h, "GET", BASE, ALICE)).body).toEqual({
      status: TELEGRAM_LINK_STATUSES.linked,
      username: CHATS.alice.username,
      linkedAt: TELEGRAM_HARNESS_START.toISOString(),
    });
    expect((await call(h, "GET", BASE, BOB)).body).toEqual({
      status: TELEGRAM_LINK_STATUSES.notLinked,
    });
    expect((await call(h, "DELETE", BASE, BOB)).status).toBe(204);
    expect((await call(h, "GET", BASE, ALICE)).body.status).toBe(TELEGRAM_LINK_STATUSES.linked);

    expect((await call(h, "DELETE", BASE, ALICE)).status).toBe(204);
    expect((await call(h, "GET", BASE, ALICE)).body.status).toBe(TELEGRAM_LINK_STATUSES.notLinked);
  });

  test("the status never exposes the chat id", async () => {
    const h = createTelegramLinkHarness();
    const issued = await call(h, "POST", `${BASE}/codes`, ALICE);
    await h.useCases.linkTelegram(h.attempt(issued.body.code));
    expect(JSON.stringify((await call(h, "GET", BASE, ALICE)).body)).not.toContain(
      CHATS.alice.chatId,
    );
  });
});
