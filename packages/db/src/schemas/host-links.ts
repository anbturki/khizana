import { primaryId, softDelete, timestamps } from "@anbase/db";
import { LINK_ORIGINS, type LinkKind, TARGET_STATES, type TargetState } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { inList, workspaceFkColumn } from "./host-columns";

const LIVE_TARGET_STATE = "live" satisfies TargetState;

export const link = pgTable(
  "link",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    fromApp: text("from_app").notNull(),
    fromKind: text("from_kind").notNull(),
    fromId: text("from_id").notNull(),
    toApp: text("to_app").notNull(),
    toKind: text("to_kind").notNull(),
    toId: text("to_id").notNull(),
    toVersion: text("to_version"),
    kind: text("kind").$type<LinkKind>().notNull(),
    origin: text("origin", { enum: LINK_ORIGINS }).notNull(),
    targetState: text("target_state", { enum: TARGET_STATES }).notNull().default(LIVE_TARGET_STATE),
    createdBy: text("created_by").notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("link_live_uq")
      .on(
        t.workspaceId,
        t.fromApp,
        t.fromKind,
        t.fromId,
        t.toApp,
        t.toKind,
        t.toId,
        t.kind,
        t.origin,
      )
      .where(sql`${t.deletedAt} is null`),
    index("link_from_idx").on(t.workspaceId, t.fromApp, t.fromKind, t.fromId, t.createdAt, t.id),
    index("link_to_idx").on(t.workspaceId, t.toApp, t.toKind, t.toId, t.createdAt, t.id),
    check("link_origin_ck", inList(t.origin, LINK_ORIGINS)),
    check("link_target_state_ck", inList(t.targetState, TARGET_STATES)),
    check(
      "link_not_self_ck",
      sql`(${t.fromApp}, ${t.fromKind}, ${t.fromId}) <> (${t.toApp}, ${t.toKind}, ${t.toId})`,
    ),
  ],
);
