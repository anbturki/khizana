import type { BackupTargetKind } from "@khizana/shared/host";

/** One file of a snapshot; `path` is relative to the snapshot, such as `data/work/items.json`. */
export interface BackupObject {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** A workspace's backup on one day, written by one attempt of one run. */
export interface SnapshotRef {
  readonly workspaceId: string;
  /** `YYYY-MM-DD`, UTC. */
  readonly date: string;
  readonly runId: string;
  readonly attempt: number;
  /** No earlier snapshot this month succeeded on this target, so this one is also kept as the month's. */
  readonly firstOfMonth: boolean;
}

export interface SnapshotWriter {
  put(object: BackupObject): Promise<void>;
  /** Makes the snapshot durable and answers where it is, such as a key prefix. */
  finish(): Promise<string>;
}

/** Where backups go. Writing the same day again never loses the copy already held. */
export interface BackupTarget {
  readonly kind: BackupTargetKind;
  open(ref: SnapshotRef): Promise<SnapshotWriter>;
}
