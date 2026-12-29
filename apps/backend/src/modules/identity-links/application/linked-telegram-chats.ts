export interface LinkedTelegramChats {
  /** Undefined when the member has not linked Telegram. */
  chatIdFor(userId: string): Promise<string | undefined>;
  /** Chat ids by user id; a user with no linked chat is left out. */
  chatsFor(userIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
