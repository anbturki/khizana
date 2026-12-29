import { type HostDbExecutor, telegramLink, telegramLinkCode } from "@khizana/db/host";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { LinkedTelegramChats } from "../application/linked-telegram-chats";
import type { TelegramLinkRepository } from "../application/telegram-link-store";

export function createDrizzleTelegramLinks(exec: HostDbExecutor): TelegramLinkRepository {
  return {
    async replaceCode(code) {
      await exec.delete(telegramLinkCode).where(eq(telegramLinkCode.userId, code.userId));
      await exec.insert(telegramLinkCode).values({ ...code, consumedAt: null });
    },

    async findCode(codeHash) {
      const [row] = await exec
        .select()
        .from(telegramLinkCode)
        .where(eq(telegramLinkCode.codeHash, codeHash))
        .limit(1);
      return row ?? null;
    },

    async consumeCode(codeHash, at) {
      const unconsumed = and(
        eq(telegramLinkCode.codeHash, codeHash),
        isNull(telegramLinkCode.consumedAt),
      );
      const rows = await exec
        .update(telegramLinkCode)
        .set({ consumedAt: at })
        .where(unconsumed)
        .returning({ codeHash: telegramLinkCode.codeHash });
      return rows.length === 1;
    },

    async findByUser(userId) {
      const [row] = await exec
        .select()
        .from(telegramLink)
        .where(eq(telegramLink.userId, userId))
        .limit(1);
      return row ?? null;
    },

    async findByChat(chatId) {
      const [row] = await exec
        .select()
        .from(telegramLink)
        .where(eq(telegramLink.chatId, chatId))
        .limit(1);
      return row ?? null;
    },

    async save(link) {
      const { userId, ...chat } = link;
      await exec
        .insert(telegramLink)
        .values(link)
        .onConflictDoUpdate({ target: telegramLink.userId, set: chat });
    },

    async remove(userId) {
      const [row] = await exec
        .delete(telegramLink)
        .where(eq(telegramLink.userId, userId))
        .returning();
      return row ?? null;
    },
  };
}

export function createDrizzleLinkedTelegramChats(exec: HostDbExecutor): LinkedTelegramChats {
  return {
    async chatIdFor(userId) {
      const [row] = await exec
        .select({ chatId: telegramLink.chatId })
        .from(telegramLink)
        .where(eq(telegramLink.userId, userId))
        .limit(1);
      return row?.chatId;
    },

    async chatsFor(userIds) {
      if (userIds.length === 0) return new Map();
      const rows = await exec
        .select({ userId: telegramLink.userId, chatId: telegramLink.chatId })
        .from(telegramLink)
        .where(inArray(telegramLink.userId, [...userIds]));
      return new Map(rows.map((row) => [row.userId, row.chatId]));
    },
  };
}
