import { primaryId, timestamps } from "@anbase/db";
import { BACKUP_SNAPSHOT_STATUSES, BACKUP_TARGET_KINDS } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgTable, text, unique } from "drizzle-orm/pg-core";
import { inList, workspaceFkColumn } from "./host-columns";

/** One target's copy of one workspace backup run; the bytes live in the target, not here. */
export const backupSnapshot = pgTable(
  "backup_snapshot",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    runId: text("run_id").notNull(),
    snapshotDate: text("snapshot_date").notNull(),
    target: text("target", { enum: BACKUP_TARGET_KINDS }).notNull(),
    status: text("status", { enum: BACKUP_SNAPSHOT_STATUSES }).notNull(),
    objectCount: integer("object_count").notNull(),
    byteCount: bigint("byte_count", { mode: "number" }).notNull(),
    location: text("location"),
    errorCode: text("error_code"),
    ...timestamps,
  },
  (t) => [
    unique("backup_snapshot_run_target_uq").on(t.workspaceId, t.runId, t.target),
    index("backup_snapshot_ws_recent_idx").on(t.workspaceId, t.createdAt, t.id),
    check("backup_snapshot_target_ck", inList(t.target, BACKUP_TARGET_KINDS)),
    check("backup_snapshot_status_ck", inList(t.status, BACKUP_SNAPSHOT_STATUSES)),
    check("backup_snapshot_date_ck", sql`${t.snapshotDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
    check("backup_snapshot_counts_ck", sql`${t.objectCount} >= 0 and ${t.byteCount} >= 0`),
  ],
);
