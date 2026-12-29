import { describe, expect, test } from "bun:test";
import { createMemoryObjectStore } from "../modules/shared/testing/memory-object-store";
import { lazyObjectStore } from "./lazy-object-store";

describe("lazyObjectStore", () => {
  test("loads nothing until the first call, then loads once", async () => {
    const backing = createMemoryObjectStore();
    let loads = 0;
    const store = lazyObjectStore("local-directory", async () => {
      loads += 1;
      return backing;
    });
    expect(loads).toBe(0);

    await store.put("k", new Uint8Array([1, 2]), "text/plain");
    expect(await store.fetch("k")).not.toBeNull();
    await store.remove("k");
    expect(await store.presignGet("k", 60)).toBeNull();
    expect(loads).toBe(1);
    expect(backing.keys()).toEqual([]);
  });

  test("a store that cannot load fails the call, not the process", async () => {
    const store = lazyObjectStore("local-directory", async () => {
      throw new Error("no storage settings");
    });
    await expect(store.fetch("k")).rejects.toThrow("no storage settings");
  });
});
