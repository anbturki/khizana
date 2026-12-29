import type { KeysetCursor, KeysetPage } from "@anbase/db";
import type { BackupSnapshotStatus, BackupTargetKind } from "@khizana/shared/host";
import type { AuditedScope } from "../../audit/core/run-audited";
import type { RunQueue } from "../../jobs/core/use-case-types";

export interface NewBackupSnapshot {
  readonly workspaceId: string;
  readonly runId: string;
  readonly snapshotDate: string;
  readonly target: BackupTargetKind;
  readonly status: BackupSnapshotStatus;
  readonly objectCount: number;
  readonly byteCount: number;
  /** Where the target put it; null when it failed. */
  readonly location: string | null;
  readonly errorCode: string | null;
}

export interface BackupSnapshotRow extends NewBackupSnapshot {
  readonly id: string;
  readonly createdAt: Date;
}

export interface SnapshotListQuery {
  readonly workspaceId: string;
  readonly cursor: KeysetCursor<string> | null;
  readonly limit: number;
}

export interface BackupSnapshotRepository {
  /** A run that is retried replaces its own rows. */
  saveAll(rows: readonly NewBackupSnapshot[]): Promise<void>;
  /** Newest first. */
  list(query: SnapshotListQuery): Promise<KeysetPage<BackupSnapshotRow>>;
  /** Whether a snapshot dated in `month` (`YYYY-MM`) already succeeded on `target`. */
  succeededInMonth(workspaceId: string, target: BackupTargetKind, month: string): Promise<boolean>;
}

/** Every workspace, for the schedule, which acts for no member. */
export interface BackupWorkspaces {
  listIds(afterId: string | null, limit: number): Promise<readonly string[]>;
  /** The workspace's first owner; null when it has none. */
  ownerOf(workspaceId: string): Promise<string | null>;
}

export interface BackupTxScope extends AuditedScope {
  readonly snapshots: BackupSnapshotRepository;
  readonly runs: RunQueue;
}
