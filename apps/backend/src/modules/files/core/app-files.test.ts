import { describe, expect, test } from "bun:test";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} from "@anbase/errors";
import type { SaveFileInput } from "@khizana/host-sdk";
import { FILE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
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
} from "../testing/file-fixture";
import { FILE_STATUS } from "./file-access";
import { bytesContent, FILE_ERROR_CODES } from "./file-rules";

const editor = callAs(USERS.editor);
const other = callAs(USERS.other);
const viewer = callAs(USERS.viewer);
const RECORD = { kind: KIND, id: "r-1" };
const PNG = {
  app: APP,
  name: "photo.png",
  mimeType: "image/png",
  content: bytesContent(pngBytes()),
};

function save(overrides: Partial<SaveFileInput> = {}): SaveFileInput {
  return {
    record: RECORD,
    name: "scan.pdf",
    mimeType: "application/pdf",
    bytes: pngBytes(),
    ...overrides,
  };
}

async function codeOf(attempt: Promise<unknown>): Promise<string> {
  const error = await attempt.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof AppError)) throw new Error("expected an AppError");
  return error.code;
}

describe("saveFile", () => {
  test("stores an attached file for the app's record and writes the audit row", async () => {
    const f = fileFixture();
    const view = await f.app.saveFile(editor, APP, save());

    expect(view.record).toEqual(RECORD);
    expect(f.store.rows()[0]?.status).toBe(FILE_STATUS.attached);
    expect(f.audit.events.map((event) => event.action)).toEqual([FILE_AUDIT_ACTIONS.saved]);
  });

  test("a kind the app does not declare, or a viewer, is refused", async () => {
    const f = fileFixture();
    const undeclared = f.app.saveFile(editor, APP, save({ record: { kind: "nope", id: "r" } }));
    await expect(undeclared).rejects.toBeInstanceOf(UnprocessableError);
    await expect(f.app.saveFile(viewer, APP, save())).rejects.toBeInstanceOf(ForbiddenError);
    const stranger = f.app.saveFile(callAs(USERS.editor, OTHER_WS), APP, save());
    await expect(stranger).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a record holds at most filesPerRecord files", async () => {
    const f = fileFixture({ limits: { filesPerRecord: 1 } });
    await f.app.saveFile(editor, APP, save());
    expect(await codeOf(f.app.saveFile(editor, APP, save()))).toBe(FILE_ERROR_CODES.recordFull);
    expect(f.objects.keys()).toHaveLength(1);
  });
});

describe("attachFile", () => {
  test("claims the caller's staged upload for a record", async () => {
    const f = fileFixture();
    const staged = await f.member.uploadFile(editor, PNG);
    const attached = await f.app.attachFile(editor, APP, staged.id, RECORD);

    expect(attached.record).toEqual(RECORD);
    expect(f.audit.events.at(-1)?.action).toBe(FILE_AUDIT_ACTIONS.attached);
    expect(await f.app.listAppFiles(other, APP, RECORD)).toHaveLength(1);
  });

  test("another member's upload or another app's file is not found", async () => {
    const f = fileFixture();
    const staged = await f.member.uploadFile(editor, PNG);
    const byOther = f.app.attachFile(other, APP, staged.id, RECORD);
    await expect(byOther).rejects.toBeInstanceOf(NotFoundError);
    const toOtherApp = f.app.attachFile(editor, OTHER_APP, staged.id, RECORD);
    await expect(toOtherApp).rejects.toBeInstanceOf(NotFoundError);
  });

  test("an attached file cannot be attached again, and a full record refuses it", async () => {
    const f = fileFixture({ limits: { filesPerRecord: 1 } });
    const first = await f.member.uploadFile(editor, PNG);
    await f.app.attachFile(editor, APP, first.id, RECORD);
    const again = f.app.attachFile(editor, APP, first.id, { kind: KIND, id: "r-2" });
    await expect(again).rejects.toBeInstanceOf(ConflictError);

    const second = await f.member.uploadFile(editor, PNG);
    const full = f.app.attachFile(editor, APP, second.id, RECORD);
    expect(await codeOf(full)).toBe(FILE_ERROR_CODES.recordFull);
  });
});

describe("removeFile and removeAllFor", () => {
  test("removeFile deletes the app's file, frees its space and queues the purge", async () => {
    const f = fileFixture();
    const saved = await f.app.saveFile(editor, APP, save());
    await f.app.removeFile(editor, APP, saved.id);

    expect(await f.app.findAppFile(editor, APP, saved.id)).toBeNull();
    expect((await f.member.fileUsage(editor)).usedBytes).toBe(0);
    expect(f.runs.queued.map((run) => run.triggerId)).toEqual([saved.id]);
    expect(f.audit.events.at(-1)?.action).toBe(FILE_AUDIT_ACTIONS.deleted);
  });

  test("another app cannot remove it and a viewer cannot remove anything", async () => {
    const f = fileFixture();
    const saved = await f.app.saveFile(editor, APP, save());
    const otherApp = f.app.removeFile(editor, OTHER_APP, saved.id);
    await expect(otherApp).rejects.toBeInstanceOf(NotFoundError);
    const byViewer = f.app.removeFile(viewer, APP, saved.id);
    await expect(byViewer).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("removeAllFor deletes every file of a record in one audit row", async () => {
    const f = fileFixture();
    await f.app.saveFile(editor, APP, save());
    await f.app.saveFile(editor, APP, save());
    await f.app.saveFile(editor, APP, save({ record: { kind: KIND, id: "r-2" } }));

    expect(await f.app.removeAllFor(editor, APP, RECORD)).toBe(2);
    expect(await f.app.removeAllFor(editor, APP, RECORD)).toBe(0);
    const deletions = f.audit.events.filter((e) => e.action === FILE_AUDIT_ACTIONS.deleted);
    expect(deletions).toHaveLength(1);
    expect(deletions[0]?.target).toEqual(RECORD);
    expect(deletions[0]?.summary).toEqual({ files: 2 });
  });
});

describe("app reads", () => {
  test("find, list and read reach the app's own files only", async () => {
    const f = fileFixture();
    const saved = await f.app.saveFile(editor, APP, save());

    expect((await f.app.findAppFile(other, APP, saved.id))?.id).toBe(saved.id);
    expect(await f.app.findAppFile(other, OTHER_APP, saved.id)).toBeNull();
    expect(await f.app.listAppFiles(other, OTHER_APP, RECORD)).toEqual([]);
    const content = await f.app.readAppFile(other, APP, saved.id);
    expect(content === null ? null : await streamBytes(content.stream)).toEqual(pngBytes());
  });
});
