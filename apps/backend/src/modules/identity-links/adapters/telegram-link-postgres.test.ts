import { describe, expect, test } from "bun:test";
import { memoryRateLimiter } from "@anbase/rate-limit";
import { type HostDb, telegramLinkCode } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { TELEGRAM_LINK_ERROR_CODES, TELEGRAM_LINK_LIMITS } from "@khizana/shared/host";
import { eq } from "drizzle-orm";
import { createMemoryAuditLog } from "../../audit/testing/memory-audit";
import { inRolledBackHostDb } from "../../shared/testing/host-database";
import { createDrizzleUnitOfWork } from "../../shared/unit-of-work";
import { createTelegramLinkUseCases } from "../application/telegram-link-use-cases";
import { CHATS, createTelegramLinkHarness } from "../testing/telegram-link-harness";
import {
  createDrizzleLinkedTelegramChats,
  createDrizzleTelegramLinks,
} from "./drizzle-telegram-links";
import { createRandomLinkCodes } from "./random-link-codes";

const window = { windowMs: TELEGRAM_LINK_LIMITS.rateWindowMs };
const harness = createTelegramLinkHarness();

async function insertUser(db: HostDb): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name: "telegram probe", email: `${id}@example.test` });
  return id;
}

function useCasesOn(db: HostDb) {
  const audit = createMemoryAuditLog();
  return createTelegramLinkUseCases({
    links: createDrizzleTelegramLinks(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      links: createDrizzleTelegramLinks(exec),
      audit: audit.sink,
    })),
    failureSink: audit.sink,
    codes: createRandomLinkCodes(),
    issueLimiter: memoryRateLimiter({ limit: TELEGRAM_LINK_LIMITS.issuesPerWindow, ...window }),
    attemptLimiter: memoryRateLimiter({
      limit: TELEGRAM_LINK_LIMITS.attemptsPerChatPerWindow,
      ...window,
    }),
    clock: () => new Date(),
    codeTtlMs: TELEGRAM_LINK_LIMITS.codeTtlMs,
    botUsername: null,
    botConfigured: true,
  });
}

describe("telegram linking on postgres", () => {
  test("a code links its member's chat and the notify lookup sees it", async () => {
    await inRolledBackHostDb(async (db) => {
      const alice = await insertUser(db);
      const useCases = useCasesOn(db);
      const { code } = await useCases.issueCode(harness.caller(alice));

      await useCases.linkTelegram(harness.attempt(code));

      expect(await createDrizzleLinkedTelegramChats(db).chatIdFor(alice)).toBe(CHATS.alice.chatId);
    });
  });

  test("a refused contested link rolls back, so the code still works once the chat is free", async () => {
    await inRolledBackHostDb(async (db) => {
      const alice = await insertUser(db);
      const bob = await insertUser(db);
      const useCases = useCasesOn(db);
      await useCases.linkTelegram(
        harness.attempt((await useCases.issueCode(harness.caller(alice))).code),
      );
      const { code } = await useCases.issueCode(harness.caller(bob));

      await expect(useCases.linkTelegram(harness.attempt(code))).rejects.toMatchObject({
        code: TELEGRAM_LINK_ERROR_CODES.chatInUse,
      });
      await useCases.unlink(harness.caller(alice));

      expect(await useCases.linkTelegram(harness.attempt(code))).toEqual({ userId: bob });
    });
  });

  test("deleting the user deletes the link and the code", async () => {
    await inRolledBackHostDb(async (db) => {
      const alice = await insertUser(db);
      const useCases = useCasesOn(db);
      const links = createDrizzleTelegramLinks(db);
      await useCases.linkTelegram(
        harness.attempt((await useCases.issueCode(harness.caller(alice))).code),
      );
      await useCases.issueCode(harness.caller(alice));

      await db.delete(user).where(eq(user.id, alice));

      const codes = await db
        .select()
        .from(telegramLinkCode)
        .where(eq(telegramLinkCode.userId, alice));
      expect(await links.findByUser(alice)).toBeNull();
      expect(await links.findByChat(CHATS.alice.chatId)).toBeNull();
      expect(codes).toEqual([]);
    });
  });
});
