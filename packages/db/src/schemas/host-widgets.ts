import { primaryId, timestamps } from "@anbase/db";
import { WIDGET_KINDS, WIDGET_SIZES } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { inList, instantColumn, workspaceFkColumn } from "./host-columns";

/**
 * One widget on a member's home: which source it shows, in what size and place. It names its
 * source by id and never holds the source's data.
 */
export const homeWidget = pgTable(
  "home_widget",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    memberId: text("member_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: WIDGET_KINDS }).notNull(),
    app: text("app").notNull(),
    widgetKey: text("widget_key"),
    ref: uuid("ref"),
    size: text("size", { enum: WIDGET_SIZES }).notNull(),
    position: integer("position").notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    unique("home_widget_ws_id_uq").on(t.workspaceId, t.id),
    index("home_widget_member_idx").on(t.workspaceId, t.memberId, t.position),
    check("home_widget_kind_ck", inList(t.kind, WIDGET_KINDS)),
    check("home_widget_size_ck", inList(t.size, WIDGET_SIZES)),
    check("home_widget_position_ck", sql`${t.position} >= 0`),
  ],
);

/** Marks that a member's home got its default once, so a home they emptied stays empty. */
export const homeLayout = pgTable(
  "home_layout",
  {
    workspaceId: workspaceFkColumn(),
    memberId: text("member_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    initializedAt: instantColumn("initialized_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.memberId] })],
);
