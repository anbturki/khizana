import { describe, expect, test } from "bun:test";
import { FILE_STATUS, LIVE_STATUSES } from "./file-access";
import type {
  FileRecord,
  FileRepository,
  FileRow,
  FileUsageRepository,
  NewFile,
} from "./file-repository";

export interface FileStoreHarness {
  readonly files: FileRepository;
  readonly usage: FileUsageRepository;
  /** Two fresh workspaces the adapter may write to. */
  workspaces(): Promise<{ readonly a: string; readonly b: string }>;
}

export type WithFileStore = (work: (harness: FileStoreHarness) => Promise<void>) => Promise<void>;

const APP = "fixture";
const OTHER_APP = "other";
const RECORD: FileRecord = { kind: "probe", id: "r-1" };
const OTHER_RECORD: FileRecord = { kind: "probe", id: "r-2" };
const SHA = "a".repeat(64);
const QUOTA = 100;
const CONCURRENT_RESERVES = 20;
const RESERVE_BYTES = 7;
const HOUR_MS = 3_600_000;

function newFile(workspaceId: string, overrides: Partial<NewFile> = {}): NewFile {
  const id = crypto.randomUUID();
  return {
    id,
    workspaceId,
    app: APP,
    record: null,
    name: "receipt.pdf",
    mimeType: "application/pdf",
    byteSize: 10,
    storageKey: `ws/${workspaceId}/${APP}/${id}`,
    uploadedBy: "user-1",
    ...overrides,
  };
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

export function describeFileStoreContract(name: string, withStore: WithFileStore) {
  describe(`${name} file store contract`, () => {
    describe("status moves", () => {
      test("an upload is pending, then staged once stored, then attached", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const pending = await files.insertPending(newFile(a));
          expect(pending.status).toBe(FILE_STATUS.pending);
          expect(pending.sha256).toBeNull();

          const staged = await files.markStored(a, pending.id, SHA, new Date());
          expect(staged?.status).toBe(FILE_STATUS.staged);
          expect(staged?.sha256).toBe(SHA);

          const attached = await files.attach(a, pending.id, RECORD, new Date());
          expect(attached?.status).toBe(FILE_STATUS.attached);
          expect(attached?.record).toEqual(RECORD);
        });
      });

      test("a save that names a record is attached once stored", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const pending = await files.insertPending(newFile(a, { record: RECORD }));
          const stored = await files.markStored(a, pending.id, SHA, new Date());
          expect(stored?.status).toBe(FILE_STATUS.attached);
          expect(await files.listFor(a, APP, RECORD, 10)).toHaveLength(1);
        });
      });

      test("storing twice, attaching an attached file or a deleted one is refused", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const row = await files.insertPending(newFile(a));
          await files.markStored(a, row.id, SHA, new Date());

          expect(await files.markStored(a, row.id, SHA, new Date())).toBeNull();
          await files.attach(a, row.id, RECORD, new Date());
          expect(await files.attach(a, row.id, OTHER_RECORD, new Date())).toBeNull();

          await files.markDeleted(a, [row.id], LIVE_STATUSES, new Date());
          expect(await files.attach(a, row.id, RECORD, new Date())).toBeNull();
          expect(await files.markDeleted(a, [row.id], LIVE_STATUSES, new Date())).toEqual([]);
        });
      });

      test("markDeleted changes only rows in the given statuses", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const staged = await files.insertPending(newFile(a));
          await files.markStored(a, staged.id, SHA, new Date());
          const pending = await files.insertPending(newFile(a));

          const deleted = await files.markDeleted(
            a,
            [staged.id, pending.id],
            [FILE_STATUS.staged],
            new Date(),
          );

          expect(deleted.map((row) => row.id)).toEqual([staged.id]);
          expect(deleted[0]?.deletedAt).not.toBeNull();
          expect((await files.find(a, pending.id))?.status).toBe(FILE_STATUS.pending);
        });
      });

      test("an id that is not a stored id is simply not found", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          expect(await files.find(a, "not-a-file-id")).toBeNull();
          expect(await files.attach(a, "not-a-file-id", RECORD, new Date())).toBeNull();
          expect(await files.markDeleted(a, ["x"], LIVE_STATUSES, new Date())).toEqual([]);
          expect(await files.markPurged(a, "x", new Date())).toBe(false);
        });
      });

      test("a deleted file is purged once", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const row = await files.insertPending(newFile(a));
          expect(await files.markPurged(a, row.id, new Date())).toBe(false);

          await files.markDeleted(a, [row.id], LIVE_STATUSES, new Date());
          expect(await files.markPurged(a, row.id, new Date())).toBe(true);
          expect(await files.markPurged(a, row.id, new Date())).toBe(false);
          expect((await files.find(a, row.id))?.purgedAt).not.toBeNull();
        });
      });
    });

    describe("records", () => {
      test("listFor and countFor see only attached files of that app and record", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          const first = await files.insertPending(newFile(a, { record: RECORD }));
          await files.markStored(a, first.id, SHA, new Date());
          const second = await files.insertPending(newFile(a, { record: RECORD }));
          await files.markStored(a, second.id, SHA, new Date());
          await files.insertPending(newFile(a, { record: RECORD }));
          const otherApp = await files.insertPending(
            newFile(a, { app: OTHER_APP, record: RECORD }),
          );
          await files.markStored(a, otherApp.id, SHA, new Date());
          const otherRecord = await files.insertPending(newFile(a, { record: OTHER_RECORD }));
          await files.markStored(a, otherRecord.id, SHA, new Date());
          await files.markDeleted(a, [second.id], LIVE_STATUSES, new Date());

          const listed = await files.listFor(a, APP, RECORD, 10);
          expect(listed.map((row) => row.id)).toEqual([first.id]);
          expect(await files.countFor(a, APP, RECORD)).toBe(1);
          expect(await files.listFor(a, APP, OTHER_RECORD, 0)).toEqual([]);
        });
      });

      test("markDeletedFor deletes every attached file of one record", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a } = await workspaces();
          for (const record of [RECORD, RECORD, OTHER_RECORD]) {
            const row = await files.insertPending(newFile(a, { record }));
            await files.markStored(a, row.id, SHA, new Date());
          }

          expect(await files.markDeletedFor(a, APP, RECORD, new Date())).toHaveLength(2);
          expect(await files.countFor(a, APP, RECORD)).toBe(0);
          expect(await files.countFor(a, APP, OTHER_RECORD)).toBe(1);
        });
      });
    });

    describe("expiry", () => {
      test("listExpired takes pending and staged rows past their own cutoff", async () => {
        await withStore(async ({ files, workspaces }) => {
          const { a, b } = await workspaces();
          const pending = await files.insertPending(newFile(a));
          const staged = await files.insertPending(newFile(b));
          await files.markStored(b, staged.id, SHA, new Date());
          const attached = await files.insertPending(newFile(a, { record: RECORD }));
          await files.markStored(a, attached.id, SHA, new Date());

          const pendingOnly = await files.listExpired(
            { pendingBefore: hoursFromNow(1), stagedBefore: hoursFromNow(-1) },
            10,
          );
          const both = await files.listExpired(
            { pendingBefore: hoursFromNow(1), stagedBefore: hoursFromNow(1) },
            10,
          );
          const bounded = await files.listExpired(
            { pendingBefore: hoursFromNow(1), stagedBefore: hoursFromNow(1) },
            1,
          );

          const ours = (rows: readonly FileRow[]) =>
            rows
              .filter((row) => row.workspaceId === a || row.workspaceId === b)
              .map((row) => row.id);
          expect(ours(pendingOnly)).toEqual([pending.id]);
          expect(new Set(ours(both))).toEqual(new Set([pending.id, staged.id]));
          expect(bounded).toHaveLength(1);
        });
      });
    });

    describe("usage", () => {
      test("reserve refuses past the quota and release never goes below zero", async () => {
        await withStore(async ({ usage, workspaces }) => {
          const { a } = await workspaces();
          expect(await usage.used(a)).toBe(0);
          expect(await usage.reserve(a, QUOTA + 1, QUOTA)).toBe(false);
          expect(await usage.reserve(a, 60, QUOTA)).toBe(true);
          expect(await usage.reserve(a, 41, QUOTA)).toBe(false);
          expect(await usage.reserve(a, 40, QUOTA)).toBe(true);
          expect(await usage.used(a)).toBe(QUOTA);

          await usage.release(a, 30);
          expect(await usage.used(a)).toBe(70);
          await usage.release(a, 1_000);
          expect(await usage.used(a)).toBe(0);
        });
      });

      test("concurrent reserves never pass the quota", async () => {
        await withStore(async ({ usage, workspaces }) => {
          const { a } = await workspaces();
          const attempts = Array.from({ length: CONCURRENT_RESERVES }, () =>
            usage.reserve(a, RESERVE_BYTES, QUOTA),
          );
          const granted = (await Promise.all(attempts)).filter(Boolean).length;

          expect(granted).toBe(Math.floor(QUOTA / RESERVE_BYTES));
          expect(await usage.used(a)).toBeLessThanOrEqual(QUOTA);
        });
      });
    });

    describe("tenancy", () => {
      test("another workspace's id finds, attaches and deletes nothing", async () => {
        await withStore(async ({ files, usage, workspaces }) => {
          const { a, b } = await workspaces();
          const row = await files.insertPending(newFile(a, { record: RECORD }));
          await files.markStored(a, row.id, SHA, new Date());
          await usage.reserve(a, 10, QUOTA);

          expect(await files.find(b, row.id)).toBeNull();
          expect(await files.markStored(b, row.id, SHA, new Date())).toBeNull();
          expect(await files.markDeleted(b, [row.id], LIVE_STATUSES, new Date())).toEqual([]);
          expect(await files.markDeletedFor(b, APP, RECORD, new Date())).toEqual([]);
          expect(await files.listFor(b, APP, RECORD, 10)).toEqual([]);
          expect(await files.markPurged(b, row.id, new Date())).toBe(false);
          await usage.release(b, 10);

          expect((await files.find(a, row.id))?.status).toBe(FILE_STATUS.attached);
          expect(await usage.used(a)).toBe(10);
          expect(await usage.used(b)).toBe(0);
        });
      });
    });
  });
}
