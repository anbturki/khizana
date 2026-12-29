import { describe, expect, test } from "bun:test";
import type { BackupTarget, SnapshotRef } from "../application/backup-target";

export interface TargetUnderTest {
  readonly target: BackupTarget;
  /** Whether the target holds `path` of the snapshot, under the name it gives that object. */
  holds(ref: SnapshotRef, path: string): Promise<boolean>;
}

function newRef(): SnapshotRef {
  return {
    workspaceId: crypto.randomUUID(),
    date: "2026-11-19",
    runId: "run-1",
    attempt: 1,
    firstOfMonth: true,
  };
}

const OBJECTS = [
  { path: "data/platform/pages_markdown.json", text: '{"items":[]}' },
  { path: "manifest.json", text: '{"format":"khizana.backup"}' },
];

async function writeSnapshot(target: BackupTarget, ref: SnapshotRef): Promise<string> {
  const writer = await target.open(ref);
  await OBJECTS.reduce(
    (done, object) =>
      done.then(() =>
        writer.put({
          path: object.path,
          bytes: new TextEncoder().encode(object.text),
          contentType: "application/json",
        }),
      ),
    Promise.resolve(),
  );
  return writer.finish();
}

/** Every backup target adapter passes this against its real service. */
export function backupTargetContract(name: string, make: () => TargetUnderTest | null): void {
  const subject = make();
  describe.skipIf(subject === null)(`backup target contract: ${name}`, () => {
    test("a finished snapshot holds every object and answers where it is", async () => {
      if (subject === null) return;
      const ref = newRef();

      const location = await writeSnapshot(subject.target, ref);

      expect(location).not.toBe("");
      const held = await Promise.all(OBJECTS.map((object) => subject.holds(ref, object.path)));
      expect(held).toEqual(OBJECTS.map(() => true));
    });

    test("writing the same day again keeps a copy of it", async () => {
      if (subject === null) return;
      const ref = newRef();

      await writeSnapshot(subject.target, ref);
      const again = await writeSnapshot(subject.target, { ...ref, runId: "run-2" });

      expect(again).not.toBe("");
      expect(await subject.holds(ref, "manifest.json")).toBe(true);
    });
  });
}
