import type { WritableObjectStore } from "@anbase/storage";
import type { BackupTargetKind } from "@khizana/shared/host";
import { monthOf } from "../application/backup-retention";
import type { BackupTarget, SnapshotRef } from "../application/backup-target";

const S3 = "s3" satisfies BackupTargetKind;

// Lifecycle and lock rules on the bucket can key on these prefixes, so they never change.
export const BACKUP_PREFIXES = { daily: "daily/", monthly: "monthly/" } as const;

// Locked objects cannot be overwritten, so every attempt writes under its own folder.
function attemptFolder(ref: SnapshotRef): string {
  return `${ref.runId}.${ref.attempt}/`;
}

export function dailyPrefix(ref: SnapshotRef): string {
  return `${BACKUP_PREFIXES.daily}${ref.workspaceId}/${ref.date}/${attemptFolder(ref)}`;
}

export function monthlyPrefix(ref: SnapshotRef): string {
  return `${BACKUP_PREFIXES.monthly}${ref.workspaceId}/${monthOf(ref.date)}/${attemptFolder(ref)}`;
}

/** The backup bucket; its lock and lifecycle rules keep and expire each copy by prefix. */
export function createS3BackupTarget(store: Pick<WritableObjectStore, "put">): BackupTarget {
  return {
    kind: S3,
    async open(ref) {
      const daily = dailyPrefix(ref);
      const prefixes = ref.firstOfMonth ? [daily, monthlyPrefix(ref)] : [daily];
      return {
        put: async (object) => {
          await Promise.all(
            prefixes.map((prefix) =>
              store.put(`${prefix}${object.path}`, object.bytes, object.contentType),
            ),
          );
        },
        finish: async () => daily,
      };
    },
  };
}
