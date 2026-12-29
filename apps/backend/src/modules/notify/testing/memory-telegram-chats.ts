import type { LinkedTelegramChats } from "../core/linked-telegram-chats";

export interface MemoryTelegramChats extends LinkedTelegramChats {
  link(userId: string, chatId: string): void;
  unlink(userId: string): void;
}

export function createMemoryTelegramChats(
  initial: Readonly<Record<string, string>> = {},
): MemoryTelegramChats {
  const chats = new Map(Object.entries(initial));
  return {
    async chatsFor(userIds) {
      const linked = new Map<string, string>();
      for (const userId of userIds) {
        const chatId = chats.get(userId);
        if (chatId !== undefined) linked.set(userId, chatId);
      }
      return linked;
    },
    link(userId, chatId) {
      chats.set(userId, chatId);
    },
    unlink(userId) {
      chats.delete(userId);
    },
  };
}
