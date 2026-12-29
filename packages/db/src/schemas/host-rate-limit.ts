import { integer, pgTable, text } from "drizzle-orm/pg-core";
import { instantColumn } from "./host-columns";

/** One fixed window per rate-limit key, shared by every Worker isolate. */
export const rateLimitWindow = pgTable("rate_limit_window", {
  key: text("key").primaryKey(),
  windowStart: instantColumn("window_start").notNull(),
  count: integer("count").notNull(),
});
