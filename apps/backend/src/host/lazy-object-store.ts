import type { StorageAdapter, WritableObjectStore } from "@anbase/storage";

/** Loads the store on first use, so a process that never touches a file never needs its settings. */
export function lazyObjectStore(
  kind: StorageAdapter,
  load: () => Promise<WritableObjectStore>,
): WritableObjectStore {
  let loading: Promise<WritableObjectStore> | undefined;
  const store = () => {
    loading ??= load();
    return loading;
  };
  return {
    kind,
    async put(key, bytes, contentType) {
      return (await store()).put(key, bytes, contentType);
    },
    async fetch(key, range) {
      return (await store()).fetch(key, range);
    },
    async remove(key) {
      return (await store()).remove(key);
    },
    async presignGet(key, expiresInSeconds) {
      return (await store()).presignGet(key, expiresInSeconds);
    },
  };
}
