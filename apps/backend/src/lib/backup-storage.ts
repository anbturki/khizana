import { createRequestScopedStore, type R2BucketLike, r2BindingStore } from "@anbase/storage";
import { BACKUP_ENV_KEYS } from "@khizana/shared/host";
import { s3StoreFromEnv } from "./storage-settings";

export const BACKUP_S3_KEYS = {
  bucket: BACKUP_ENV_KEYS.s3Bucket,
  endpoint: BACKUP_ENV_KEYS.s3Endpoint,
  region: BACKUP_ENV_KEYS.s3Region,
  accessKeyId: BACKUP_ENV_KEYS.s3AccessKeyId,
  secretAccessKey: BACKUP_ENV_KEYS.s3SecretAccessKey,
} as const;

// Read on first use only, so a process that never writes a backup needs none of these.
const scoped = createRequestScopedStore({ fallback: () => s3StoreFromEnv(BACKUP_S3_KEYS) });

export const backupStorage = scoped.store;

/** Runs `fn` against a Worker's backup bucket; without one, against S3. */
export function runWithBackupBucket<T>(fn: () => T, bucket: R2BucketLike | undefined): T {
  if (bucket === undefined) return fn();
  return scoped.runWithStore(r2BindingStore(bucket), fn);
}
