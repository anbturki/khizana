import { createRequestScopedStore, type R2BucketLike, r2BindingStore } from "@anbase/storage";
import { fileStoreFromEnv } from "./storage-settings";

// A Worker request uses its own R2 binding; everywhere else the settings choose the store.
const scoped = createRequestScopedStore({ fallback: () => fileStoreFromEnv() });

export const storage = scoped.store;

/** Runs `fn` against a Worker request's R2 bucket; without one, against the store in the settings. */
export function runWithBucket<T>(fn: () => T, bucket: R2BucketLike | undefined): T {
  if (bucket === undefined) return fn();
  return scoped.runWithStore(r2BindingStore(bucket), fn);
}
