import type { LinkedTelegramChats } from "../application/linked-telegram-chats";
import type {
  StoredLinkCode,
  TelegramLink,
  TelegramLinkRepository,
} from "../application/telegram-link-store";

interface State {
  readonly codes: Map<string, StoredLinkCode>;
  readonly links: Map<string, TelegramLink>;
}

function chatHolder(state: State, chatId: string): TelegramLink | null {
  return [...state.links.values()].find((link) => link.chatId === chatId) ?? null;
}

function repositoryOn(state: State): TelegramLinkRepository {
  return {
    async replaceCode(code) {
      const { codes } = state;
      for (const [hash, stored] of codes) {
        if (stored.userId === code.userId) codes.delete(hash);
      }
      codes.set(code.codeHash, { ...code, consumedAt: null });
    },
    async findCode(codeHash) {
      return state.codes.get(codeHash) ?? null;
    },
    async consumeCode(codeHash, at) {
      const { codes } = state;
      const stored = codes.get(codeHash);
      if (stored === undefined || stored.consumedAt !== null) return false;
      codes.set(codeHash, { ...stored, consumedAt: at });
      return true;
    },
    async findByUser(userId) {
      return state.links.get(userId) ?? null;
    },
    async findByChat(chatId) {
      return chatHolder(state, chatId);
    },
    async save(link) {
      const holder = chatHolder(state, link.chatId);
      if (holder !== null && holder.userId !== link.userId) {
        throw new Error("telegram_link_chat_uq: the chat is linked to another member");
      }
      state.links.set(link.userId, link);
    },
    async remove(userId) {
      const { links } = state;
      const removed = links.get(userId) ?? null;
      links.delete(userId);
      return removed;
    },
  };
}

export interface MemoryTelegramLinks {
  readonly links: TelegramLinkRepository;
  readonly linkedChats: LinkedTelegramChats;
  codesOf(userId: string): readonly StoredLinkCode[];
}

/** Writes apply at once and survive a rolled-back unit of work; the Postgres suite covers rollback. */
export function createMemoryTelegramLinks(): MemoryTelegramLinks {
  const state: State = { codes: new Map(), links: new Map() };
  const links = repositoryOn(state);
  return {
    links,
    linkedChats: {
      async chatIdFor(userId) {
        return state.links.get(userId)?.chatId;
      },
      async chatsFor(userIds) {
        const chats = new Map<string, string>();
        for (const userId of userIds) {
          const chatId = state.links.get(userId)?.chatId;
          if (chatId !== undefined) chats.set(userId, chatId);
        }
        return chats;
      },
    },
    codesOf(userId) {
      return [...state.codes.values()].filter((code) => code.userId === userId);
    },
  };
}
