import type { JsonValue } from "@anbase/errors";
import type { AppRecordScope } from "@khizana/shared/host";
import type { AuditedScope } from "../../audit/core/run-audited";

export interface RecordCollection {
  readonly workspaceId: string;
  readonly app: string;
  readonly collection: string;
  readonly scope: AppRecordScope;
  /** The member's id for member records; empty for workspace records. */
  readonly ownerId: string;
}

export interface RecordKey extends RecordCollection {
  readonly id: string;
}

export interface StoredRecord extends RecordKey {
  readonly data: JsonValue;
  readonly version: number;
  readonly updatedAt: Date;
}

export interface RecordRepository {
  find(key: RecordKey): Promise<StoredRecord | null>;
  /**
   * Stores `data` and returns the record; null when `expectedVersion` does not match what is
   * stored. Undefined replaces anything, 0 requires the record to be absent.
   */
  write(
    key: RecordKey,
    data: JsonValue,
    expectedVersion: number | undefined,
    now: Date,
  ): Promise<StoredRecord | null>;
  /** With `expectedVersion`, removes only a record stored at that version. */
  remove(key: RecordKey, expectedVersion?: number): Promise<boolean>;
  /** Every record the app holds in the workspace, across collections, scopes and members. */
  countForApp(workspaceId: string, app: string): Promise<number>;
  /** Removes a batch of the app's records in the workspace, any collection; 0 once none is left. */
  removeBatchForApp(workspaceId: string, app: string, limit: number): Promise<number>;
  /** Ids ascending; `after` is the last id of the previous page. */
  list(
    collection: RecordCollection,
    limit: number,
    after: string | undefined,
  ): Promise<readonly StoredRecord[]>;
}

export interface RecordTxScope extends AuditedScope {
  readonly records: RecordRepository;
}
