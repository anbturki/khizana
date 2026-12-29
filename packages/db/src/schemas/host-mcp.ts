import { primaryId, timestamps } from "@anbase/db";
import { OPERATION_ACCESS } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, unique } from "drizzle-orm/pg-core";
import { apikey, organization, user } from "./auth";
import { allInList, instantColumn, workspaceIdColumn } from "./host-columns";

/** Binds one API key to one workspace and one member; the key's own metadata is client-writable. */
export const mcpConnection = pgTable(
  "mcp_connection",
  {
    id: primaryId(),
    workspaceId: workspaceIdColumn().references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    apiKeyId: text("api_key_id")
      .notNull()
      .references(() => apikey.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    scopes: text("scopes", { enum: OPERATION_ACCESS }).array().notNull(),
    /** Null reaches every app the member may open. */
    miniApps: text("mini_apps").array(),
    revokedAt: instantColumn("revoked_at"),
    revokedBy: text("revoked_by"),
    ...timestamps,
  },
  (t) => [
    unique("mcp_connection_api_key_uq").on(t.apiKeyId),
    index("mcp_connection_ws_user_idx").on(t.workspaceId, t.userId),
    check("mcp_connection_scopes_ck", allInList(t.scopes, OPERATION_ACCESS)),
    check("mcp_connection_scopes_present_ck", sql`cardinality(${t.scopes}) > 0`),
  ],
);
