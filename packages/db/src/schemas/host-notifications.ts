import { primaryId, timestamps } from "@anbase/db";
import {
  ALL_CATEGORIES_SCOPE,
  DEFAULT_NOTIFICATION_CATEGORY,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SETTING_SCOPES,
  NOTIFY_CHANNELS,
} from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { allOrNone, inList, instantColumn, workspaceFkColumn } from "./host-columns";

export const notification = pgTable(
  "notification",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    category: text("category", { enum: NOTIFICATION_CATEGORIES })
      .notNull()
      .default(DEFAULT_NOTIFICATION_CATEGORY),
    title: text("title").notNull(),
    body: text("body").notNull(),
    subjectKind: text("subject_kind"),
    subjectId: text("subject_id"),
    key: text("key"),
    createdAt: timestamps.createdAt,
    readAt: instantColumn("read_at"),
  },
  (t) => [
    index("notification_inbox_idx").on(t.workspaceId, t.recipientUserId, t.createdAt, t.id),
    index("notification_unread_idx")
      .on(t.workspaceId, t.recipientUserId, t.createdAt, t.id)
      .where(sql`${t.readAt} is null`),
    uniqueIndex("notification_key_uq")
      .on(t.workspaceId, t.recipientUserId, t.app, t.key)
      .where(sql`${t.key} is not null`),
    check("notification_subject_ck", allOrNone(t.subjectKind, t.subjectId)),
    check("notification_category_ck", inList(t.category, NOTIFICATION_CATEGORIES)),
  ],
);

/** A missing row means the channel's default for that app. */
export const notificationSetting = pgTable(
  "notification_setting",
  {
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    category: text("category", { enum: NOTIFICATION_SETTING_SCOPES })
      .notNull()
      .default(ALL_CATEGORIES_SCOPE),
    channel: text("channel", { enum: NOTIFY_CHANNELS }).notNull(),
    enabled: boolean("enabled").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId, t.app, t.category, t.channel] }),
    check("notification_setting_category_ck", inList(t.category, NOTIFICATION_SETTING_SCOPES)),
    check("notification_setting_channel_ck", inList(t.channel, NOTIFY_CHANNELS)),
  ],
);
