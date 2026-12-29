import { timestamps } from "@anbase/db";
import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { workspaceFkColumn } from "./host-columns";

/** One finished import: re-sending the same content answers from here and changes nothing. */
export const importRun = pgTable(
  "import_run",
  {
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    importer: text("importer").notNull(),
    contentSha256: text("content_sha256").notNull(),
    itemCount: integer("item_count").notNull(),
    result: jsonb("result").notNull(),
    importedBy: text("imported_by").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.app, t.importer, t.contentSha256] }),
    check("import_run_sha_ck", sql`${t.contentSha256} ~ '^[0-9a-f]{64}$'`),
  ],
);
