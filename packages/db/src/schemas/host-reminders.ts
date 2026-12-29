import { timestamps } from "@anbase/db";
import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { instantColumn, workspaceFkColumn } from "./host-columns";

/** The member's IANA time zone; a member with no row is read as UTC. */
export const memberTimeZone = pgTable("member_time_zone", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timeZone: text("time_zone").notNull(),
  ...timestamps,
});

/** A missing row means the app's declared default for that reminder. */
export const reminderSetting = pgTable(
  "reminder_setting",
  {
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    key: text("key").notNull(),
    enabled: boolean("enabled").notNull(),
    timeOfDay: text("time_of_day").notNull(),
    nextFireAt: instantColumn("next_fire_at"),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId, t.app, t.key] }),
    index("reminder_setting_due_idx")
      .on(t.nextFireAt)
      .where(sql`${t.enabled} and ${t.nextFireAt} is not null`),
    check("reminder_setting_time_ck", sql`${t.timeOfDay} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);

/** The member's local day on which the app marked the reminder done. */
export const reminderSatisfaction = pgTable(
  "reminder_satisfaction",
  {
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    key: text("key").notNull(),
    localDate: text("local_date").notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId, t.app, t.key, t.localDate] }),
    check("reminder_satisfaction_date_ck", sql`${t.localDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
  ],
);
