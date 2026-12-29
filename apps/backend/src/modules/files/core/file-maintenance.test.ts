import { describe, expect, test } from "bun:test";
import { HOST_LIMITS } from "@khizana/shared/host";
import type { PlatformRun } from "../../jobs/core/use-case-types";
import { APP, callAs, fileFixture, KIND, pngBytes, USERS, WS } from "../testing/file-fixture";
import { FILE_STATUS } from "./file-access";
import { PURGE_SKIP_CODES } from "./file-maintenance";
import { bytesContent } from "./file-rules";

const editor = callAs(USERS.editor);
const PNG_BYTES = pngBytes();
const PNG = {
  app: APP,
  name: "photo.png",
  mimeType: "image/png",
  content: bytesContent(PNG_BYTES),
};
const MINUTE_MS = 60_000;

function purgeRun(fileId: string): PlatformRun {
  return { workspaceId: WS, runId: "run-1", triggerId: fileId, input: null, attempt: 1 };
}

describe("sweepExpired", () => {
  test("drops a staged upload no app took, frees its space and queues its purge", async () => {
    const f = fileFixture();
    const staged = await f.member.uploadFile(editor, PNG);
    await f.app.saveFile(editor, APP, {
      name: PNG.name,
      mimeType: PNG.mimeType,
      bytes: PNG_BYTES,
      record: { kind: KIND, id: "r-1" },
    });

    f.advance(HOST_LIMITS.fileStagedTtlMs - MINUTE_MS);
    expect(await f.maintenance.sweepExpired(f.now())).toBe(0);

    f.advance(2 * MINUTE_MS);
    expect(await f.maintenance.sweepExpired(f.now())).toBe(1);
    expect(f.store.rows().map((row) => row.status)).toEqual([
      FILE_STATUS.deleted,
      FILE_STATUS.attached,
    ]);
    expect(f.runs.queued.map((run) => run.triggerId)).toEqual([staged.id]);
    expect(f.runs.dispatched).toHaveLength(1);
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(PNG_BYTES.byteLength);
  });

  test("a stuck pending upload goes after the shorter pending lifetime", async () => {
    const f = fileFixture();
    await f.store.files.insertPending({
      id: crypto.randomUUID(),
      workspaceId: WS,
      app: APP,
      record: null,
      name: "stuck.png",
      mimeType: "image/png",
      byteSize: 4,
      storageKey: "ws/stuck",
      uploadedBy: USERS.editor,
    });
    f.advance(HOST_LIMITS.filePendingTtlMs + MINUTE_MS);
    expect(await f.maintenance.sweepExpired(f.now())).toBe(1);
  });
});

describe("purgeFile", () => {
  test("removes a deleted file's bytes once and succeeds on a retry", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);
    await f.member.deleteFile(editor, id);

    expect((await f.maintenance.purgeFile(purgeRun(id))).status).toBe("succeeded");
    expect(f.objects.keys()).toEqual([]);
    expect(f.store.rows()[0]?.purgedAt).not.toBeNull();
    expect((await f.maintenance.purgeFile(purgeRun(id))).status).toBe("succeeded");
  });

  test("never purges a live file, and skips an unknown one", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);

    const live = await f.maintenance.purgeFile(purgeRun(id));
    expect(live).toEqual({ status: "skipped", errorCode: PURGE_SKIP_CODES.live });
    expect(f.objects.keys()).toHaveLength(1);
    const missing = await f.maintenance.purgeFile(purgeRun(crypto.randomUUID()));
    expect(missing).toEqual({ status: "skipped", errorCode: PURGE_SKIP_CODES.missing });
  });
});
