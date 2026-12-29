import type { KeysetCursorCodec } from "@anbase/db";
import type { Logger } from "@anbase/logger";
import type { ObjectStore } from "@anbase/storage";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import { BACKUP_DEFAULTS, type HostLimits } from "@khizana/shared/host";
import type { AuditPort } from "../modules/audit/core/audit-port";
import {
  createDrizzleBackupSnapshots,
  createDrizzleBackupWorkspaces,
} from "../modules/backup/adapters/drizzle-backup-store";
import { createBackupRunner } from "../modules/backup/application/backup-runner";
import type { BackupTarget } from "../modules/backup/application/backup-target";
import { createBackupUseCases } from "../modules/backup/application/backup-use-cases";
import {
  createInstalledExportCatalog,
  type ExportRef,
} from "../modules/backup/application/export-catalog";
import type { TransferUseCases } from "../modules/data-transfer/application/transfer-use-cases";
import type { FileRepository } from "../modules/files/core/file-repository";
import type { Recurrence } from "../modules/jobs/core/recurrence";
import type { RunDispatcher, RunQueue } from "../modules/jobs/core/use-case-types";
import type { CallerAppsReader } from "../modules/mini-apps/core/caller-apps";
import { createDrizzleUnitOfWork } from "../modules/shared/unit-of-work";
import type { MembershipPort } from "../modules/workspaces/core/membership-port";
import type { LateBackupJobs } from "./create-host-ports";

/** Where backups go and when the schedule runs; absent, nothing is backed up. */
export interface HostBackupOptions {
  readonly targets: readonly BackupTarget[];
  /** Five-field cron in UTC; the default is daily. */
  readonly cron?: string;
}

export interface BackupParts {
  readonly db: HostDb;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly limits: HostLimits;
  readonly cursors: KeysetCursorCodec;
  readonly membership: MembershipPort;
  readonly callerApps: Pick<CallerAppsReader, "load">;
  readonly recurrence: Recurrence;
  readonly audit: AuditPort;
  readonly auditIn: (exec: HostDbExecutor) => AuditPort;
  readonly runs: {
    readonly queueIn: (exec: HostDbExecutor) => RunQueue;
    readonly dispatcher: RunDispatcher;
  };
  readonly transfers: Pick<TransferUseCases, "exportData">;
  readonly hostedExports: readonly ExportRef[];
  readonly files: Pick<FileRepository, "listStored">;
  readonly objectStore: Pick<ObjectStore, "fetch">;
  readonly options: HostBackupOptions | undefined;
}

export function createBackup(parts: BackupParts) {
  const { db, cursors, clock, limits } = parts;
  const logger = parts.logger.child({ component: "backup" });
  const targets = parts.options?.targets ?? [];
  const workspaces = createDrizzleBackupWorkspaces(db);
  const snapshots = createDrizzleBackupSnapshots(db, cursors);
  const uow = createDrizzleUnitOfWork(db, (exec) => ({
    snapshots: createDrizzleBackupSnapshots(exec, cursors),
    runs: parts.runs.queueIn(exec),
    audit: parts.auditIn(exec),
  }));
  const useCases = createBackupUseCases({
    targets,
    cron: parts.options?.cron ?? BACKUP_DEFAULTS.cron,
    recurrence: parts.recurrence,
    membership: parts.membership,
    workspaces,
    snapshots,
    uow,
    failureSink: parts.audit,
    dispatcher: parts.runs.dispatcher,
    cursors,
    clock,
    logger,
    limits: {
      pageSize: limits.jobRunsPageSize,
      maxPageSize: limits.jobRunsMaxPageSize,
      scan: limits.ticksClaimLimit,
    },
  });
  const runner = createBackupRunner({
    targets,
    sources: {
      exports: createInstalledExportCatalog(parts.callerApps, parts.hostedExports),
      exportData: parts.transfers.exportData,
      files: parts.files,
      objectStore: parts.objectStore,
      filePageSize: limits.ticksClaimLimit,
    },
    membership: parts.membership,
    workspaces,
    snapshots,
    uow,
    clock,
    logger,
  });
  const jobs: LateBackupJobs = { run: runner.runBackup, scheduleDue: useCases.scheduleDue };
  return { useCases, jobs };
}
