import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { instantColumn } from "./host-columns";

/** A member's own Telegram chat; identity is per user, so there is no workspace column. */
export const telegramLink = pgTable(
  "telegram_link",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    chatId: text("chat_id").notNull(),
    telegramUserId: text("telegram_user_id").notNull(),
    username: text("username"),
    linkedAt: instantColumn("linked_at").notNull(),
  },
  (t) => [uniqueIndex("telegram_link_chat_uq").on(t.chatId)],
);

/** One-time link codes, stored as a digest only; a member holds at most one at a time. */
export const telegramLinkCode = pgTable(
  "telegram_link_code",
  {
    codeHash: text("code_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: instantColumn("created_at").notNull(),
    expiresAt: instantColumn("expires_at").notNull(),
    consumedAt: instantColumn("consumed_at"),
  },
  (t) => [index("telegram_link_code_user_idx").on(t.userId)],
);
