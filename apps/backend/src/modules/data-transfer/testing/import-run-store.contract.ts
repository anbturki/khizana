import { describe, expect, test } from "bun:test";
import type { ImportRun, ImportRunRepository } from "../application/transfer-store";

export interface ImportRunHarness {
  readonly runs: ImportRunRepository;
  context(): Promise<{ readonly workspaceId: string; readonly userId: string }>;
}

export type WithImportRunStore = (
  work: (harness: ImportRunHarness) => Promise<void>,
) => Promise<void>;

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);

function runFor(
  workspaceId: string,
  userId: string,
  overrides: Partial<ImportRun> = {},
): ImportRun {
  return {
    workspaceId,
    app: "practice",
    importer: "calls",
    contentSha256: SHA_A,
    itemCount: 3,
    result: { created: 2, updated: 1, unchanged: 0 },
    importedBy: userId,
    ...overrides,
  };
}

export function describeImportRunStoreContract(name: string, withStore: WithImportRunStore) {
  describe(`${name} import run store contract`, () => {
    test("a saved run reads back, and an unknown one is null", async () => {
      await withStore(async ({ runs, context }) => {
        const { workspaceId, userId } = await context();
        const run = runFor(workspaceId, userId);
        expect(await runs.find(run)).toBeNull();
        expect(await runs.save(run)).toBe(true);
        expect(await runs.find(run)).toEqual(run);
      });
    });

    test("the first run for a key stays; a second save reports false and changes nothing", async () => {
      await withStore(async ({ runs, context }) => {
        const { workspaceId, userId } = await context();
        const first = runFor(workspaceId, userId);
        expect(await runs.save(first)).toBe(true);
        expect(
          await runs.save({ ...first, result: { created: 9, updated: 9, unchanged: 9 } }),
        ).toBe(false);
        expect(await runs.find(first)).toEqual(first);
      });
    });

    test("workspace, app, importer and content each make a separate key", async () => {
      await withStore(async ({ runs, context }) => {
        const a = await context();
        const b = await context();
        await runs.save(runFor(a.workspaceId, a.userId));
        for (const other of [
          runFor(b.workspaceId, a.userId),
          runFor(a.workspaceId, a.userId, { app: "other" }),
          runFor(a.workspaceId, a.userId, { importer: "moves" }),
          runFor(a.workspaceId, a.userId, { contentSha256: SHA_B }),
        ]) {
          expect(await runs.find(other)).toBeNull();
        }
      });
    });
  });
}
