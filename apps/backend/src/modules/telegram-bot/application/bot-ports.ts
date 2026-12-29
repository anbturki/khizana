export interface ChatReplies {
  /** Plain text, never parsed as markup. Throws when Telegram did not take the message. */
  send(chatId: string, text: string): Promise<void>;
}

export interface ChatAccount {
  readonly userId: string;
  /** Null when the member has no name set. */
  readonly displayName: string | null;
}

export interface ChatAccounts {
  /** The Khizana account the chat is linked to, or null. */
  forChat(chatId: string): Promise<ChatAccount | null>;
  forUser(userId: string): Promise<ChatAccount | null>;
}

export interface SeenUpdates {
  /** True once per update id; Telegram redelivers an update until it gets a 2xx. */
  firstSighting(updateId: number): Promise<boolean>;
}
