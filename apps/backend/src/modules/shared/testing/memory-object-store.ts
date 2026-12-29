import type { ByteRange, WritableObjectStore } from "@anbase/storage";

interface StoredBytes {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

export interface MemoryObjectStore extends WritableObjectStore {
  keys(): readonly string[];
  bytesAt(key: string): Uint8Array | null;
}

function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

/** An object store in a map; like R2 it cannot presign, so reads stream through `fetch`. */
export function createMemoryObjectStore(): MemoryObjectStore {
  const objects = new Map<string, StoredBytes>();
  return {
    kind: "local-directory",
    async put(key, bytes, contentType) {
      objects.set(key, { bytes: bytes.slice(), contentType });
    },
    async fetch(key, range?: ByteRange) {
      const object = objects.get(key);
      if (object === undefined) return null;
      const bytes = range === undefined ? object.bytes : object.bytes.slice(range.start, range.end);
      return { stream: streamOf(bytes), contentType: object.contentType };
    },
    async remove(key) {
      objects.delete(key);
    },
    async presignGet() {
      return null;
    },
    keys: () => [...objects.keys()],
    bytesAt: (key) => objects.get(key)?.bytes ?? null,
  };
}
