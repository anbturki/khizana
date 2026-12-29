import { timestamps } from "@anbase/db";
import { APP_RECORD_SCOPES } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { inList, workspaceFkColumn } from "./host-columns";

/** One document an app keeps for itself; the host never reads what is inside `data`. */
export const appRecord = pgTable(
  "app_record",
  {
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    collection: text("collection").notNull(),
    scope: text("scope", { enum: APP_RECORD_SCOPES }).notNull(),
    ownerId: text("owner_id").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    version: integer("version").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.app, t.collection, t.scope, t.ownerId, t.id] }),
    check("app_record_scope_ck", inList(t.scope, APP_RECORD_SCOPES)),
    check("app_record_owner_ck", sql`(${t.scope} = 'member') = (${t.ownerId} <> '')`),
    check("app_record_version_ck", sql`${t.version} >= 1`),
  ],
);
