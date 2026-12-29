import type { OwnRef } from "@khizana/host-sdk";
import type { FileStatus } from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { RunQueue } from "../../jobs/core/use-case-types";

export const FILE_STORE_KINDS = ["postgres"] as const;
export type FileStoreKind = (typeof FILE_STORE_KINDS)[number];

/** A record the owning app declares; files never carry its version. */
export interface FileRecord {
  readonly kind: string;
  readonly id: string;
}

export interface NewFile {
  readonly id: string;
  readonly workspaceId: string;
  readonly app: string;
  /** Null for an upload that waits for the app to attach it. */
  readonly record: FileRecord | null;
  readonly name: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly storageKey: string;
  readonly uploadedBy: string;
}

export interface FileRow extends NewFile {
  readonly status: FileStatus;
  /** Null until the bytes are stored. */
  readonly sha256: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly deletedAt: Date | null;
  readonly purgedAt: Date | null;
}

export interface ExpiryCutoffs {
  readonly pendingBefore: Date;
  readonly stagedBefore: Date;
}

export interface FileRepository {
  insertPending(file: NewFile): Promise<FileRow>;
  /** Pending becomes attached when the file names a record, else staged; null when no longer pending. */
  markStored(workspaceId: string, id: string, sha256: string, at: Date): Promise<FileRow | null>;
  /** Any status, deleted included. */
  find(workspaceId: string, id: string): Promise<FileRow | null>;
  /** Attached files only, oldest first. */
  listFor(
    workspaceId: string,
    app: string,
    record: FileRecord,
    limit: number,
  ): Promise<readonly FileRow[]>;
  countFor(workspaceId: string, app: string, record: FileRecord): Promise<number>;
  /** Staged only; null when the file is not staged. */
  attach(workspaceId: string, id: string, record: FileRecord, at: Date): Promise<FileRow | null>;
  /** Returns the rows that were in one of `from` and are now deleted. */
  markDeleted(
    workspaceId: string,
    ids: readonly string[],
    from: readonly FileStatus[],
    at: Date,
  ): Promise<readonly FileRow[]>;
  markDeletedFor(
    workspaceId: string,
    app: string,
    record: FileRecord,
    at: Date,
  ): Promise<readonly FileRow[]>;
  /** Deletes a batch of the app's live files, any status; returns the rows it deleted. */
  markDeletedBatchForApp(
    workspaceId: string,
    app: string,
    at: Date,
    limit: number,
  ): Promise<readonly FileRow[]>;
  /** Staged and attached files, by id, after `afterId` when given. */
  listStored(
    workspaceId: string,
    afterId: string | null,
    limit: number,
  ): Promise<readonly FileRow[]>;
  /** Across workspaces, oldest change first. */
  listExpired(cutoffs: ExpiryCutoffs, limit: number): Promise<readonly FileRow[]>;
  /** Deleted files only; false when the file is not deleted or already purged. */
  markPurged(workspaceId: string, id: string, at: Date): Promise<boolean>;
}

export interface FileUsageRepository {
  /** Atomic: false, and nothing reserved, when `used + bytes` would pass `quota`. */
  reserve(workspaceId: string, bytes: number, quota: number): Promise<boolean>;
  /** Never goes below zero. */
  release(workspaceId: string, bytes: number): Promise<void>;
  used(workspaceId: string): Promise<number>;
}

export interface FileTxScope {
  readonly files: FileRepository;
  readonly usage: FileUsageRepository;
  readonly audit: AuditPort;
  readonly runs: RunQueue;
}

/** Which files an app may keep in a workspace. */
export interface FileAppPolicy {
  /** The app's accepted types when it is installed with `files.write` granted, else null. */
  acceptedTypes(workspaceId: string, app: string): Promise<readonly string[] | null>;
}

export function toFileRecord(ref: OwnRef): FileRecord {
  return { kind: ref.kind, id: ref.id };
}
