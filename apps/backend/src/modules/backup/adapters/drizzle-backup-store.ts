import {
  fetchKeysetPage,
  type KeysetCursorCodec,
  type KeysetDirection,
  keysetOrderBy,
  keysetSeek,
} from "@anbase/db";
import { member, organization } from "@khizana/db";
import { backupSnapshot, type HostDbExecutor } from "@khizana/db/host";
import { and, asc, eq, gt, like, sql } from "drizzle-orm";
import { BACKUP_OWNER, SNAPSHOT_STATUS } from "../application/backup-rules";
import type {
  BackupSnapshotRepository,
  BackupSnapshotRow,
  BackupWorkspaces,
} from "../application/backup-store";

const NEWEST_FIRST: KeysetDirection = "desc";

function toRow(row: typeof backupSnapshot.$inferSelect): BackupSnapshotRow {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    runId: row.runId,
    snapshotDate: row.snapshotDate,
    target: row.target,
    status: row.status,
    objectCount: row.objectCount,
    byteCount: row.byteCount,
    location: row.location,
    errorCode: row.errorCode,
    createdAt: row.createdAt,
  };
}

export function createDrizzleBackupSnapshots(
  exec: HostDbExecutor,
  cursors: Pick<KeysetCursorCodec, "encode">,
): BackupSnapshotRepository {
  return {
    async saveAll(rows) {
      if (!rows.length) return;
      await exec
        .insert(backupSnapshot)
        .values([...rows])
        .onConflictDoUpdate({
          target: [backupSnapshot.workspaceId, backupSnapshot.runId, backupSnapshot.target],
          set: {
            status: sql`excluded.status`,
            objectCount: sql`excluded.object_count`,
            byteCount: sql`excluded.byte_count`,
            location: sql`excluded.location`,
            errorCode: sql`excluded.error_code`,
            updatedAt: sql`now()`,
          },
        });
    },

    list(query) {
      const after =
        query.cursor === null
          ? undefined
          : keysetSeek(backupSnapshot.createdAt, backupSnapshot.id, query.cursor, NEWEST_FIRST);
      return fetchKeysetPage(
        async (limit) => {
          const rows = await exec
            .select()
            .from(backupSnapshot)
            .where(and(eq(backupSnapshot.workspaceId, query.workspaceId), after))
            .orderBy(...keysetOrderBy(backupSnapshot.createdAt, backupSnapshot.id, NEWEST_FIRST))
            .limit(limit);
          return rows.map(toRow);
        },
        query.limit,
        (last) => cursors.encode({ sortValue: last.createdAt.toISOString(), id: last.id }),
      );
    },

    async succeededInMonth(workspaceId, target, month) {
      const [found] = await exec
        .select({ id: backupSnapshot.id })
        .from(backupSnapshot)
        .where(
          and(
            eq(backupSnapshot.workspaceId, workspaceId),
            eq(backupSnapshot.target, target),
            eq(backupSnapshot.status, SNAPSHOT_STATUS.succeeded),
            like(backupSnapshot.snapshotDate, `${month}-%`),
          ),
        )
        .limit(1);
      return found !== undefined;
    },
  };
}

/** Workspaces are better-auth organizations; their owners are members with the owner role. */
export function createDrizzleBackupWorkspaces(exec: HostDbExecutor): BackupWorkspaces {
  return {
    async listIds(afterId, limit) {
      const rows = await exec
        .select({ id: organization.id })
        .from(organization)
        .where(afterId === null ? undefined : gt(organization.id, afterId))
        .orderBy(asc(organization.id))
        .limit(limit);
      return rows.map((row) => row.id);
    },

    async ownerOf(workspaceId) {
      const [owner] = await exec
        .select({ userId: member.userId })
        .from(member)
        .where(and(eq(member.organizationId, workspaceId), eq(member.role, BACKUP_OWNER)))
        .orderBy(asc(member.createdAt), asc(member.id))
        .limit(1);
      return owner?.userId ?? null;
    },
  };
}
