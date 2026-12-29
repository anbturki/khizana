import type { AuditedScope } from "../../audit/core/run-audited";

export interface TelegramChat {
  readonly chatId: string;
  readonly telegramUserId: string;
  readonly username: string | null;
}

export interface TelegramLink extends TelegramChat {
  readonly userId: string;
  readonly linkedAt: Date;
}

export interface LinkCode {
  readonly codeHash: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export interface StoredLinkCode extends LinkCode {
  readonly consumedAt: Date | null;
}

export interface TelegramLinkRepository {
  /** Drops the member's earlier codes, so a member holds one live code at most. */
  replaceCode(code: LinkCode): Promise<void>;
  findCode(codeHash: string): Promise<StoredLinkCode | null>;
  /** False when the code is unknown or already consumed; of two concurrent calls only one wins. */
  consumeCode(codeHash: string, at: Date): Promise<boolean>;
  findByUser(userId: string): Promise<TelegramLink | null>;
  findByChat(chatId: string): Promise<TelegramLink | null>;
  /** Replaces the member's earlier chat. A chat already linked to another member throws. */
  save(link: TelegramLink): Promise<void>;
  /** The removed link, or null when the member had none. */
  remove(userId: string): Promise<TelegramLink | null>;
}

export interface TelegramLinkScope extends AuditedScope {
  readonly links: TelegramLinkRepository;
}
