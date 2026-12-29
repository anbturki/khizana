import { describe, expect, test } from "bun:test";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} from "@anbase/errors";
import { FILE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { createMemoryObjectStore } from "../../shared/testing/memory-object-store";
import {
  APP,
  callAs,
  fileFixture,
  KIND,
  OTHER_APP,
  OTHER_WS,
  pngBytes,
  streamBytes,
  USERS,
  WEB_ORIGIN,
  WS,
} from "../testing/file-fixture";
import { FILE_STATUS } from "./file-access";
import { bytesContent, FILE_ERROR_CODES, FILE_TARGET_KIND } from "./file-rules";

const editor = callAs(USERS.editor);
const other = callAs(USERS.other);
const viewer = callAs(USERS.viewer);
const PNG_BYTES = pngBytes();
const PNG = {
  app: APP,
  name: "photo.png",
  mimeType: "image/png",
  content: bytesContent(PNG_BYTES),
};

async function rejection(attempt: Promise<unknown>): Promise<AppError> {
  const error = await attempt.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof AppError)) throw new Error("expected an AppError");
  return error;
}

describe("uploadFile", () => {
  test("stages the file, stores its bytes, reserves its size and writes the audit row", async () => {
    const f = fileFixture();
    const view = await f.member.uploadFile(editor, PNG);

    expect(view.record).toBeNull();
    expect(view.mimeType).toBe("image/png");
    expect(view.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(view.href).toBe(`${WEB_ORIGIN}/files/${WS}/${view.id}`);
    expect(view.href).not.toContain("/api");
    expect(f.store.rows()[0]?.status).toBe(FILE_STATUS.staged);
    expect(f.objects.keys()).toEqual([`ws/${WS}/${APP}/${view.id}`]);
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(PNG_BYTES.byteLength);

    const [event, ...rest] = f.audit.events;
    expect(rest).toEqual([]);
    expect(event?.action).toBe(FILE_AUDIT_ACTIONS.uploaded);
    expect(event?.result).toBe("success");
    expect(event?.target).toEqual({ kind: FILE_TARGET_KIND, id: view.id });
    expect(event?.summary).toMatchObject({ app: APP, byteSize: PNG_BYTES.byteLength });
  });

  test("the media type is stored without parameters and in lowercase", async () => {
    const f = fileFixture();
    const view = await f.member.uploadFile(editor, { ...PNG, mimeType: "IMAGE/PNG; q=1" });
    expect(view.mimeType).toBe("image/png");
  });

  test("a viewer cannot upload", async () => {
    const f = fileFixture();
    await expect(f.member.uploadFile(viewer, PNG)).rejects.toBeInstanceOf(ForbiddenError);
    expect(f.store.rows()).toEqual([]);
    expect(f.objects.keys()).toEqual([]);
  });

  test("a workspace the caller is not in is not found", async () => {
    const f = fileFixture();
    const attempt = f.member.uploadFile(callAs(USERS.editor, OTHER_WS), PNG);
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    expect(f.audit.events).toEqual([]);
  });

  test("a type the app does not accept, or an app that takes no files, is refused", async () => {
    const f = fileFixture();
    const html = await rejection(f.member.uploadFile(editor, { ...PNG, mimeType: "text/html" }));
    const noFiles = await rejection(f.member.uploadFile(editor, { ...PNG, app: OTHER_APP }));
    const junk = await rejection(f.member.uploadFile(editor, { ...PNG, mimeType: "png" }));

    for (const error of [html, noFiles, junk]) {
      expect(error).toBeInstanceOf(UnprocessableError);
      expect(error.code).toBe(FILE_ERROR_CODES.typeNotAccepted);
    }
    expect(f.store.rows()).toEqual([]);
  });

  test("a file over the size limit is refused before anything is written", async () => {
    const f = fileFixture({ limits: { fileMaxBytes: 8 } });
    const error = await rejection(f.member.uploadFile(editor, PNG));
    expect(error).toBeInstanceOf(UnprocessableError);
    expect(error.code).toBe(FILE_ERROR_CODES.tooLarge);
    expect(f.store.rows()).toEqual([]);
  });

  test("an unsafe name or an empty file is refused", async () => {
    const f = fileFixture();
    const refused = [
      { ...PNG, name: "../etc/passwd" },
      { ...PNG, name: "a\u0000b.png" },
      { ...PNG, content: bytesContent(new Uint8Array()) },
    ];
    for (const input of refused) {
      await expect(f.member.uploadFile(editor, input)).rejects.toBeInstanceOf(UnprocessableError);
    }
  });

  test("a file past the workspace quota is refused and the refusal is audited", async () => {
    const f = fileFixture({ limits: { fileWorkspaceQuotaBytes: 20 } });
    await f.member.uploadFile(editor, PNG);
    const error = await rejection(f.member.uploadFile(editor, PNG));

    expect(error).toBeInstanceOf(ConflictError);
    expect(error.code).toBe(FILE_ERROR_CODES.quotaExceeded);
    const failure = f.audit.events.at(-1);
    expect(failure?.result).toBe("failure");
    expect(failure?.reason).toBe(FILE_ERROR_CODES.quotaExceeded);
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(PNG_BYTES.byteLength);
  });

  test("a failed store gives the space back and leaves no live file", async () => {
    const failing = { ...createMemoryObjectStore(), put: () => Promise.reject(new Error("down")) };
    const f = fileFixture({ objectStore: failing });

    await expect(f.member.uploadFile(editor, PNG)).rejects.toThrow("down");
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(0);
    expect(f.store.rows().map((row) => row.status)).toEqual([FILE_STATUS.deleted]);
    expect(f.runs.queued).toHaveLength(1);
  });
});

describe("getFile and readFile", () => {
  test("the uploader sees and reads a staged file", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);

    expect((await f.member.getFile(editor, id)).id).toBe(id);
    const content = await f.member.readFile(editor, id);
    expect(await streamBytes(content.stream)).toEqual(PNG_BYTES);
  });

  test("another member's staged file is not found", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);
    await expect(f.member.getFile(other, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(f.member.readFile(other, id)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("an attached file is seen only while the app shows the caller its record", async () => {
    const f = fileFixture();
    const saved = await f.app.saveFile(editor, APP, {
      record: { kind: KIND, id: "r-1" },
      name: "scan.pdf",
      mimeType: "application/pdf",
      bytes: pngBytes(),
    });

    await expect(f.member.getFile(other, saved.id)).rejects.toBeInstanceOf(NotFoundError);
    f.showRecord("r-1");
    expect((await f.member.getFile(other, saved.id)).record).toEqual({ kind: KIND, id: "r-1" });
  });

  test("another workspace's file is not found, even when its record is shown", async () => {
    const f = fileFixture();
    const member = callAs(USERS.other, OTHER_WS);
    const theirs = await f.app.saveFile(member, APP, {
      record: { kind: KIND, id: "r-1" },
      name: "scan.pdf",
      mimeType: "application/pdf",
      bytes: pngBytes(),
    });
    f.showRecord("r-1");
    expect((await f.member.getFile(member, theirs.id)).id).toBe(theirs.id);

    const probe = callAs(USERS.editor, OTHER_WS);
    await expect(f.member.getFile(probe, theirs.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(f.member.readFile(probe, theirs.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(f.member.getFile(editor, theirs.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("an unknown id is not found", async () => {
    const f = fileFixture();
    await expect(f.member.getFile(editor, "missing")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("deleteFile", () => {
  test("the uploader deletes a staged file: space back, purge queued, audit row", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);
    await f.member.deleteFile(editor, id);

    expect(f.store.rows()[0]?.status).toBe(FILE_STATUS.deleted);
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(0);
    expect(f.runs.queued.map((run) => [run.handler, run.triggerId])).toEqual([["files.purge", id]]);
    expect(f.runs.dispatched).toHaveLength(1);
    expect(f.audit.events.at(-1)?.action).toBe(FILE_AUDIT_ACTIONS.deleted);
    await expect(f.member.getFile(editor, id)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a viewer cannot delete and another member's upload is not found", async () => {
    const f = fileFixture();
    const { id } = await f.member.uploadFile(editor, PNG);
    await expect(f.member.deleteFile(viewer, id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(f.member.deleteFile(other, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(f.store.rows()[0]?.status).toBe(FILE_STATUS.staged);
  });

  test("an attached file is removed through its app, not here", async () => {
    const f = fileFixture();
    const saved = await f.app.saveFile(editor, APP, {
      record: { kind: KIND, id: "r-1" },
      name: "scan.pdf",
      mimeType: "application/pdf",
      bytes: pngBytes(),
    });
    f.showRecord("r-1");
    await expect(f.member.deleteFile(editor, saved.id)).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("fileUsage", () => {
  test("shows the quota to any member, and nothing to a stranger", async () => {
    const f = fileFixture();
    const usage = await f.member.fileUsage(viewer);
    expect(usage.quotaBytes).toBeGreaterThan(0);
    const stranger = f.member.fileUsage(callAs(USERS.viewer, OTHER_WS));
    await expect(stranger).rejects.toBeInstanceOf(NotFoundError);
  });
});
