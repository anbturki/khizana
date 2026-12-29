import { describe, expect, mock, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { FileView } from "@khizana/host-sdk";
import { formatRef, HOST_LIMITS, PLATFORM_APP } from "@khizana/shared/host";
import { FILE_ERROR_CODES, FILE_TARGET_KIND } from "../../../files/core/file-rules";
import type { FileUseCases } from "../../../files/core/use-case-types";
import type { CallContext } from "../../../shared/call-context";
import { MASKED_TOOL_ERROR, MCP_FAILURE_REASONS } from "../../core/gateway";
import { MCP_CALL_OUTCOMES } from "../../core/server-port";
import {
  errorMessageOf,
  outputOf,
  TOOL_TEST_WORKSPACE,
  toolGateway,
} from "../../testing/tool-gateway";
import { createFileTools, FILE_TOOL_NAMES } from "./file-tools";

// Not a multiple of three, so a base64 string inside the schema's length cap can still decode past it.
const MAX_BYTES = 13;
const limits = { ...HOST_LIMITS, fileMcpMaxBytes: MAX_BYTES };
const OWN_FILE = "file-1";
const SECRET = "postgres://app:hunter2@db.internal/app";

const view: FileView = {
  id: OWN_FILE,
  record: null,
  name: "note.txt",
  mimeType: "text/plain",
  byteSize: 5,
  sha256: "abc123",
  createdAt: "2026-09-28T00:00:00.000Z",
  href: "https://khizana.test/files/ws-a/file-1",
};

function bytesOf(length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => index);
}

function base64Of(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function streamOf(bytes: Uint8Array, onCancel = () => {}): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
    cancel: onCancel,
  });
}

function requireOwnFile(ctx: CallContext, fileId: string): void {
  const visible = ctx.workspaceId === TOOL_TEST_WORKSPACE && fileId === OWN_FILE;
  if (!visible) throw new NotFoundError("File not found.");
}

function fakeFiles(content: Uint8Array = bytesOf(view.byteSize)) {
  return {
    uploadFile: mock<FileUseCases["uploadFile"]>(async (_ctx, input) => ({
      ...view,
      name: input.name,
      byteSize: input.content.byteSize,
    })),
    getFile: mock<FileUseCases["getFile"]>(async (ctx, fileId) => {
      requireOwnFile(ctx, fileId);
      return view;
    }),
    readFile: mock<FileUseCases["readFile"]>(async (ctx, fileId) => {
      requireOwnFile(ctx, fileId);
      return { file: { ...view, byteSize: content.byteLength }, stream: streamOf(content) };
    }),
    deleteFile: mock<FileUseCases["deleteFile"]>(async (ctx, fileId) => {
      requireOwnFile(ctx, fileId);
    }),
    fileUsage: mock<FileUseCases["fileUsage"]>(async () => ({ usedBytes: 5, quotaBytes: 100 })),
  } satisfies FileUseCases;
}

function editorGateway(files: FileUseCases = fakeFiles()) {
  return toolGateway(createFileTools({ files, limits }), { role: "editor" });
}

const upload = (bytes: Uint8Array) => ({
  app: "fixture",
  name: "note.txt",
  mimeType: "text/plain",
  contentBase64: base64Of(bytes),
});

describe("the file tools are listed per role and scope", () => {
  test("an editor sees all five, with delete marked destructive and the reads read-only", async () => {
    const listed = await editorGateway().listed();
    const byName = new Map(listed.map((tool) => [tool.name, tool.annotations]));
    expect([...byName.keys()].sort()).toEqual(Object.values(FILE_TOOL_NAMES).sort());
    expect(byName.get(FILE_TOOL_NAMES.delete)).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
    });
    expect(byName.get(FILE_TOOL_NAMES.upload)?.destructiveHint).toBe(false);
    for (const name of [FILE_TOOL_NAMES.get, FILE_TOOL_NAMES.read, FILE_TOOL_NAMES.usage]) {
      expect(byName.get(name)?.readOnlyHint).toBe(true);
    }
  });

  test("a viewer lists no write tool and cannot call upload", async () => {
    const files = fakeFiles();
    const gateway = toolGateway(createFileTools({ files, limits }), { role: "viewer" });
    const names = (await gateway.listed()).map((tool) => tool.name);
    expect(names).not.toContain(FILE_TOOL_NAMES.upload);
    expect(names).not.toContain(FILE_TOOL_NAMES.delete);

    const outcome = await gateway.call(FILE_TOOL_NAMES.upload, upload(bytesOf(3)));
    expect(outcome.kind).toBe(MCP_CALL_OUTCOMES.unknownTool);
    expect(files.uploadFile).not.toHaveBeenCalled();
  });

  test("an editor's read-only connection lists no write tool", async () => {
    const tools = createFileTools({ files: fakeFiles(), limits });
    const gateway = toolGateway(tools, { role: "editor", scopes: ["read"] });
    const listed = await gateway.listed();
    expect(listed.every((tool) => tool.annotations.readOnlyHint)).toBe(true);
  });
});

describe("platform_upload_file", () => {
  test("decodes the bytes, acts in the connection's workspace and audits the file id", async () => {
    const files = fakeFiles();
    const gateway = editorGateway(files);
    const bytes = bytesOf(MAX_BYTES);
    const output = outputOf(await gateway.call(FILE_TOOL_NAMES.upload, upload(bytes)));

    expect(output).toMatchObject({ id: OWN_FILE, byteSize: MAX_BYTES, href: view.href });
    const [ctx, input] = files.uploadFile.mock.calls[0] ?? [];
    expect(ctx?.workspaceId).toBe(TOOL_TEST_WORKSPACE);
    expect(await input?.content.read()).toEqual(bytes);

    const [row] = gateway.audit.events;
    expect(row).toMatchObject({
      action: "mcp.tool.called",
      target: { id: FILE_TOOL_NAMES.upload },
      result: "success",
      summary: {
        targets: [formatRef({ app: PLATFORM_APP, kind: FILE_TARGET_KIND, id: OWN_FILE })],
      },
    });
  });

  test("a file one byte over the limit is refused with the size code, before the use case", async () => {
    const files = fakeFiles();
    const gateway = editorGateway(files);
    const message = errorMessageOf(
      await gateway.call(FILE_TOOL_NAMES.upload, upload(bytesOf(MAX_BYTES + 1))),
    );
    expect(message).toContain("too large");
    expect(files.uploadFile).not.toHaveBeenCalled();
    expect(gateway.audit.events[0]).toMatchObject({
      result: "failure",
      reason: FILE_ERROR_CODES.tooLarge,
    });
  });

  test("content far over the limit fails input validation", async () => {
    const files = fakeFiles();
    const gateway = editorGateway(files);
    const message = errorMessageOf(
      await gateway.call(FILE_TOOL_NAMES.upload, upload(bytesOf(MAX_BYTES * 2))),
    );
    expect(message).toContain("contentBase64");
    expect(files.uploadFile).not.toHaveBeenCalled();
  });

  test("a workspace id in the arguments is refused: the connection fixes the workspace", async () => {
    const files = fakeFiles();
    const args = { ...upload(bytesOf(3)), workspaceId: "ws-b" };
    const message = errorMessageOf(await editorGateway(files).call(FILE_TOOL_NAMES.upload, args));
    expect(message).toContain("workspaceId");
    expect(files.uploadFile).not.toHaveBeenCalled();
  });
});

describe("platform_get_file and platform_read_file", () => {
  test("another workspace's file id is not found", async () => {
    const message = errorMessageOf(
      await editorGateway().call(FILE_TOOL_NAMES.get, { fileId: "file-of-ws-b" }),
    );
    expect(message).toBe("File not found.");
  });

  test("an internal failure is masked and logged, never returned", async () => {
    const files = fakeFiles();
    files.getFile.mockImplementation(async () => {
      throw new Error(`connection refused: ${SECRET}`);
    });
    const gateway = editorGateway(files);
    const message = errorMessageOf(await gateway.call(FILE_TOOL_NAMES.get, { fileId: OWN_FILE }));
    expect(message).toBe(MASKED_TOOL_ERROR);
    expect(message).not.toContain("hunter2");
    expect(gateway.audit.events[0]).toMatchObject({ reason: MCP_FAILURE_REASONS.internal });
  });

  test("read returns the content as base64", async () => {
    const content = bytesOf(MAX_BYTES);
    const output = outputOf(
      await editorGateway(fakeFiles(content)).call(FILE_TOOL_NAMES.read, { fileId: OWN_FILE }),
    );
    expect(output).toMatchObject({ contentBase64: base64Of(content), file: { id: OWN_FILE } });
  });

  test("read refuses a file over the limit and cancels its stream unread", async () => {
    const files = fakeFiles();
    const cancel = mock(() => {});
    const big = bytesOf(MAX_BYTES + 1);
    files.readFile.mockImplementation(async () => ({
      file: { ...view, byteSize: big.byteLength },
      stream: streamOf(big, cancel),
    }));
    const gateway = editorGateway(files);
    const message = errorMessageOf(await gateway.call(FILE_TOOL_NAMES.read, { fileId: OWN_FILE }));
    expect(message).toContain("href");
    expect(cancel).toHaveBeenCalled();
    expect(gateway.audit.events[0]).toMatchObject({ reason: FILE_ERROR_CODES.tooLarge });
  });
});

describe("platform_delete_file", () => {
  test("needs confirm: true", async () => {
    const files = fakeFiles();
    const gateway = editorGateway(files);
    const message = errorMessageOf(
      await gateway.call(FILE_TOOL_NAMES.delete, { fileId: OWN_FILE }),
    );
    expect(message).toContain("confirm");
    expect(files.deleteFile).not.toHaveBeenCalled();

    const output = outputOf(
      await gateway.call(FILE_TOOL_NAMES.delete, { fileId: OWN_FILE, confirm: true }),
    );
    expect(output).toEqual({ id: OWN_FILE, deleted: true });
    expect(files.deleteFile).toHaveBeenCalledTimes(1);
  });
});

describe("platform_get_file_usage", () => {
  test("returns used and quota bytes", async () => {
    const output = outputOf(await editorGateway().call(FILE_TOOL_NAMES.usage, {}));
    expect(output).toEqual({ usedBytes: 5, quotaBytes: 100 });
  });
});
