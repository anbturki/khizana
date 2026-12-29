import { describe, expect, test } from "bun:test";
import type { RecordCollection, RecordKey, RecordRepository } from "../application/record-store";

export interface RecordStoreHarness {
  readonly records: RecordRepository;
  members(): Promise<{
    readonly workspaceA: string;
    readonly workspaceB: string;
    readonly alice: string;
    readonly bob: string;
  }>;
}

export type WithRecordStore = (
  work: (harness: RecordStoreHarness) => Promise<void>,
) => Promise<void>;

const AT = new Date("2026-11-08T10:00:00.000Z");

function keyFor(
  workspaceId: string,
  ownerId: string,
  overrides: Partial<RecordKey> = {},
): RecordKey {
  return {
    workspaceId,
    app: "practice",
    collection: "attempts",
    scope: "member",
    ownerId,
    id: "r1",
    ...overrides,
  };
}

function collectionOf(key: RecordKey): RecordCollection {
  const { id: _id, ...collection } = key;
  return collection;
}

export function describeRecordStoreContract(name: string, withStore: WithRecordStore) {
  describe(`${name} record store contract`, () => {
    test("write creates at version 1, replaces at version 2, and find reads the json back", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, alice } = await members();
        const key = keyFor(workspaceA, alice);
        const first = await records.write(key, { a: [1, { b: true }] }, undefined, AT);
        expect(first?.version).toBe(1);
        const second = await records.write(key, { a: 2 }, undefined, AT);
        expect(second?.version).toBe(2);
        expect((await records.find(key))?.data).toEqual({ a: 2 });
      });
    });

    test("expected version 0 creates only when absent, N only when it matches", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, alice } = await members();
        const key = keyFor(workspaceA, alice);
        expect(await records.write(key, { n: 1 }, 0, AT)).not.toBeNull();
        expect(await records.write(key, { n: 2 }, 0, AT)).toBeNull();
        expect(await records.write(key, { n: 3 }, 5, AT)).toBeNull();
        expect((await records.write(key, { n: 4 }, 1, AT))?.version).toBe(2);
        expect((await records.find(key))?.data).toEqual({ n: 4 });
        expect(
          await records.write(keyFor(workspaceA, alice, { id: "other" }), {}, 1, AT),
        ).toBeNull();
      });
    });

    test("another workspace, another member and the workspace scope never see the record", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, workspaceB, alice, bob } = await members();
        const key = keyFor(workspaceA, alice);
        await records.write(key, { secret: true }, undefined, AT);
        expect(await records.find(keyFor(workspaceB, alice))).toBeNull();
        expect(await records.find(keyFor(workspaceA, bob))).toBeNull();
        expect(await records.find(keyFor(workspaceA, "", { scope: "workspace" }))).toBeNull();
        expect(await records.find({ ...key, app: "other" })).toBeNull();
        expect(await records.find({ ...key, collection: "sessions" })).toBeNull();
        expect(await records.list(collectionOf(keyFor(workspaceB, alice)), 10, undefined)).toEqual(
          [],
        );
        expect(await records.remove(keyFor(workspaceB, alice))).toBe(false);
        expect(await records.find(key)).not.toBeNull();
      });
    });

    test("list is ordered by id, paged by the last id, and stays inside its collection", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, alice } = await members();
        for (const id of ["c", "a", "b"]) {
          await records.write(keyFor(workspaceA, alice, { id }), { id }, undefined, AT);
        }
        await records.write(
          keyFor(workspaceA, alice, { collection: "sessions", id: "z" }),
          {},
          undefined,
          AT,
        );
        const where = collectionOf(keyFor(workspaceA, alice));
        expect((await records.list(where, 2, undefined)).map((r) => r.id)).toEqual(["a", "b"]);
        expect((await records.list(where, 2, "b")).map((r) => r.id)).toEqual(["c"]);
      });
    });

    test("countForApp counts every collection, scope and member of one app in one workspace", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, workspaceB, alice, bob } = await members();
        await records.write(keyFor(workspaceA, alice), {}, undefined, AT);
        await records.write(keyFor(workspaceA, bob, { id: "r2" }), {}, undefined, AT);
        await records.write(keyFor(workspaceA, "", { scope: "workspace" }), {}, undefined, AT);
        await records.write(keyFor(workspaceA, alice, { app: "other" }), {}, undefined, AT);
        await records.write(keyFor(workspaceB, alice), {}, undefined, AT);
        expect(await records.countForApp(workspaceA, "practice")).toBe(3);
        expect(await records.countForApp(workspaceB, "practice")).toBe(1);
      });
    });

    test("remove reports whether anything was removed", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, alice } = await members();
        const key = keyFor(workspaceA, alice);
        await records.write(key, {}, undefined, AT);
        expect(await records.remove(key)).toBe(true);
        expect(await records.remove(key)).toBe(false);
        expect(await records.find(key)).toBeNull();
      });
    });

    test("a versioned remove deletes only the record at that version", async () => {
      await withStore(async ({ records, members }) => {
        const { workspaceA, alice } = await members();
        const key = keyFor(workspaceA, alice);
        await records.write(key, {}, undefined, AT);
        await records.write(key, {}, undefined, AT);
        expect(await records.remove(key, 1)).toBe(false);
        expect((await records.find(key))?.version).toBe(2);
        expect(await records.remove(key, 2)).toBe(true);
        expect(await records.find(key)).toBeNull();
        expect(await records.remove(key, 2)).toBe(false);
      });
    });
  });
}
