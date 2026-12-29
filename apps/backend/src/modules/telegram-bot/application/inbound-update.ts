// core.telegram.org/bots/api#chat: the values Chat.type takes.
export const TELEGRAM_CHAT_TYPES = ["private", "group", "supergroup", "channel"] as const;
export type TelegramChatType = (typeof TELEGRAM_CHAT_TYPES)[number];

export interface MessageEntity {
  readonly type: string;
  /** In UTF-16 code units, as JavaScript string indexes count. */
  readonly offset: number;
  readonly length: number;
}

export interface InboundSender {
  readonly telegramUserId: string;
  readonly username: string | null;
}

export interface InboundMessage {
  readonly chatId: string;
  /** As Telegram sent it: a value outside TELEGRAM_CHAT_TYPES is answered like a group. */
  readonly chatType: string;
  readonly sender: InboundSender | null;
  readonly text: string | null;
  readonly entities: readonly MessageEntity[];
}

/** One webhook delivery, in the host's terms. */
export interface InboundUpdate {
  readonly updateId: number;
  /** Null for any update that is not a new message. */
  readonly message: InboundMessage | null;
}
