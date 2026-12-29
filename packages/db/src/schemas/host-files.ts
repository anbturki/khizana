import { primaryId, timestamps } from "@anbase/db";
import { FILE_STATUSES, type FileStatus } from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import { bigint, check, index, pgTable, text, unique } from "drizzle-orm/pg-core";
import { allOrNone, inList, instantColumn, workspaceFkColumn } from "./host-columns";

const ATTACHED = ["attached"] as const satisfies readonly FileStatus[];
const STORED = ["staged", "attached"] as const satisfies readonly FileStatus[];
const DELETED = ["deleted"] as const satisfies readonly FileStatus[];
const SWEPT = ["pending", "staged"] as const satisfies readonly FileStatus[];

export const file = pgTable(
  "file",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    status: text("status", { enum: FILE_STATUSES }).notNull(),
    recordKind: text("record_kind"),
    recordId: text("record_id"),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    sha256: text("sha256"),
    storageKey: text("storage_key").notNull(),
    uploadedBy: text("uploaded_by").notNull(),
    ...timestamps,
    attachedAt: instantColumn("attached_at"),
    deletedAt: instantColumn("deleted_at"),
    purgedAt: instantColumn("purged_at"),
  },
  (t) => [
    unique("file_storage_key_uq").on(t.storageKey),
    index("file_record_idx")
      .on(t.workspaceId, t.app, t.recordKind, t.recordId, t.createdAt, t.id)
      .where(inList(t.status, ATTACHED)),
    index("file_sweep_idx").on(t.status, t.updatedAt).where(inList(t.status, SWEPT)),
    check("file_status_ck", inList(t.status, FILE_STATUSES)),
    check("file_byte_size_ck", sql`${t.byteSize} >= 0`),
    check("file_record_ck", allOrNone(t.recordKind, t.recordId)),
    check(
      "file_attached_ck",
      sql`not (${inList(t.status, ATTACHED)}) or (${t.recordId} is not null and ${t.attachedAt} is not null)`,
    ),
    check("file_stored_ck", sql`not (${inList(t.status, STORED)}) or ${t.sha256} is not null`),
    check("file_deleted_ck", sql`(${inList(t.status, DELETED)}) = (${t.deletedAt} is not null)`),
  ],
);

export const fileUsage = pgTable(
  "file_usage",
  {
    workspaceId: workspaceFkColumn().primaryKey(),
    usedBytes: bigint("used_bytes", { mode: "number" }).notNull().default(0),
    ...timestamps,
  },
  (t) => [check("file_usage_used_bytes_ck", sql`${t.usedBytes} >= 0`)],
);
