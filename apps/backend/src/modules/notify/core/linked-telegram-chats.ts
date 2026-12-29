export const LINKED_TELEGRAM_CHAT_KINDS = ["none", "postgres"] as const;
export type LinkedTelegramChatKind = (typeof LINKED_TELEGRAM_CHAT_KINDS)[number];

/** The private chat a user opened with the bot when linking their Telegram account. */
export interface LinkedTelegramChats {
  /** Chat ids by user id; a user with no linked chat is left out. */
  chatsFor(userIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

/** No user is linked yet, so no member is reachable on Telegram. */
export const NO_LINKED_TELEGRAM_CHATS: LinkedTelegramChats = {
  async chatsFor() {
    return new Map();
  },
};
