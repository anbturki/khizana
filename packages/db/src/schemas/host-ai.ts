import { timestamps } from "@anbase/db";
import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** What a person's model calls cost on one UTC day across every workspace, in millionths of a dollar; never any text. */
export const aiSpend = pgTable(
  "ai_spend",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    microUsd: bigint("micro_usd", { mode: "number" }).notNull(),
    calls: integer("calls").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("ai_spend_day_ck", sql`${t.day} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
    check("ai_spend_nonnegative_ck", sql`${t.microUsd} >= 0 and ${t.calls} >= 0`),
  ],
);
