import { memoryRateLimiter, type RateLimiterPort } from "@anbase/rate-limit";
import type { Actor } from "@khizana/host-sdk";
import { TELEGRAM_LINK_LIMITS } from "@khizana/shared/host";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import { type Caller, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import { userActor } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createRandomLinkCodes } from "../adapters/random-link-codes";
import type { TelegramChat } from "../application/telegram-link-store";
import {
  createTelegramLinkUseCases,
  type TelegramLinkAttempt,
  type TelegramLinkUseCases,
} from "../application/telegram-link-use-cases";
import { createMemoryTelegramLinks, type MemoryTelegramLinks } from "./memory-telegram-links";

export const TELEGRAM_HARNESS_START = new Date("2026-11-08T10:00:00.000Z");
export const BOT_USERNAME = "khizana_test_bot";
export const CHATS = {
  alice: { chatId: "1001", telegramUserId: "1001", username: "alice_tg" },
  bob: { chatId: "2002", telegramUserId: "2002", username: null },
} as const satisfies Record<string, TelegramChat>;

export interface TelegramLinkHarnessOptions {
  readonly botUsername?: string | null;
  readonly issueLimiter?: RateLimiterPort;
  readonly attemptLimiter?: RateLimiterPort;
}

export interface TelegramLinkHarness {
  readonly useCases: TelegramLinkUseCases;
  readonly store: MemoryTelegramLinks;
  readonly audit: MemoryAuditLog;
  advance(ms: number): void;
  caller(userId: string, actor?: Actor): Caller;
  attempt(code: string, chat?: TelegramChat): TelegramLinkAttempt;
}

export function createTelegramLinkHarness(
  options: TelegramLinkHarnessOptions = {},
): TelegramLinkHarness {
  let now = TELEGRAM_HARNESS_START.getTime();
  const clock = () => new Date(now);
  const window = { windowMs: TELEGRAM_LINK_LIMITS.rateWindowMs, now: () => now };
  const store = createMemoryTelegramLinks();
  const audit = createMemoryAuditLog();
  const uow = createMemoryUnitOfWork((tx) => ({
    links: store.links,
    audit: audit.inTransaction(tx),
  }));

  const useCases = createTelegramLinkUseCases({
    links: store.links,
    uow,
    failureSink: audit.sink,
    codes: createRandomLinkCodes(),
    issueLimiter:
      options.issueLimiter ??
      memoryRateLimiter({ limit: TELEGRAM_LINK_LIMITS.issuesPerWindow, ...window }),
    attemptLimiter:
      options.attemptLimiter ??
      memoryRateLimiter({ limit: TELEGRAM_LINK_LIMITS.attemptsPerChatPerWindow, ...window }),
    clock,
    codeTtlMs: TELEGRAM_LINK_LIMITS.codeTtlMs,
    botConfigured: true,
    botUsername: options.botUsername === undefined ? BOT_USERNAME : options.botUsername,
  });

  return {
    useCases,
    store,
    audit,
    advance(ms) {
      now += ms;
    },
    caller(userId, actor = userActor(userId)) {
      return { actor, requestId: "req-test", source: "web", miniAppScope: MINI_APP_SCOPE_ALL };
    },
    attempt(code, chat = CHATS.alice) {
      return { code, chat, requestId: "req-telegram" };
    },
  };
}
