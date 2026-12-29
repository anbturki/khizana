import { describe, expect, test } from "bun:test";
import { errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { HOST_LIMITS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { userActor } from "../../../shared/testing/call-context";
import { bytesContent, FILE_ERROR_CODES } from "../../core/file-rules";
import {
  APP,
  callAs,
  fileFixture,
  KIND,
  OTHER_WS,
  pngBytes,
  USERS,
  WS,
} from "../../testing/file-fixture";
import { fileRoutes } from "./file-routes";

const logger = createLogger({ name: "file-routes-test", level: "silent" });
const fileBody = z.object({ mimeType: z.string(), href: z.string() });
const errorBody = z.object({ code: z.string(), requestId: z.string() });
const usageBody = z.object({ usedBytes: z.number() });
const USER_HEADER = "x-test-user";
const ORIGIN = "http://api.test";
const MAX_BYTES = 64;
const editor = callAs(USERS.editor);
const otherWorkspaceMember = callAs(USERS.other, OTHER_WS);

function harness() {
  const f = fileFixture({ limits: { fileMaxBytes: MAX_BYTES } });
  const app = new Elysia()
    .use(requestIdPlugin)
    .use(errorPlugin(logger))
    .use(
      fileRoutes({
        files: f.member,
        caller: {
          source: "web",
          resolveActor: async (request) => {
            const userId = request.headers.get(USER_HEADER);
            return userId === null ? null : userActor(userId);
          },
        },
        limits: { ...HOST_LIMITS, fileMaxBytes: MAX_BYTES },
      }),
    );
  return { f, app };
}

function uploadRequest(body: BodyInit, headers: Record<string, string>, workspaceId = WS) {
  const query = new URLSearchParams({ app: APP, name: "photo.png" });
  return new Request(`${ORIGIN}/api/workspaces/${workspaceId}/files?${query}`, {
    method: "POST",
    headers,
    body,
  });
}

/** A fixed body declares its length, as every HTTP client sends it. */
function upload(bytes: Uint8Array<ArrayBuffer>, headers: Record<string, string>, workspaceId = WS) {
  const declared = { "content-length": String(bytes.byteLength), ...headers };
  return uploadRequest(bytes, declared, workspaceId);
}

/** A body that counts how many chunks the server pulled from it. */
function countingBody(chunks: readonly Uint8Array[]) {
  let pulled = 0;
  const queue = [...chunks];
  // A zero high-water mark stops the stream prefetching, so only a real read pulls.
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        pulled += 1;
        const next = queue.shift();
        if (next === undefined) controller.close();
        else controller.enqueue(next);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, pulled: () => pulled };
}

function asEditor(path: string, init: RequestInit = {}) {
  return new Request(`${ORIGIN}${path}`, { ...init, headers: { [USER_HEADER]: USERS.editor } });
}

describe("file routes", () => {
  test("upload answers 201 with the file, its href on the web origin", async () => {
    const { app } = harness();
    const headers = { [USER_HEADER]: USERS.editor, "content-type": "image/png" };
    const response = await app.handle(upload(pngBytes(), headers));

    expect(response.status).toBe(201);
    const body = fileBody.parse(await response.json());
    expect(body.mimeType).toBe("image/png");
    expect(body.href).not.toContain("/api");
  });

  test("a stranger gets 401 before any validation", async () => {
    const { app } = harness();
    const response = await app.handle(upload(pngBytes(), {}));
    expect(response.status).toBe(401);
  });

  test("a declared length over the limit is refused as too large before the body is read", async () => {
    const { app } = harness();
    const body = countingBody([pngBytes(MAX_BYTES + 1)]);
    const headers = {
      [USER_HEADER]: USERS.editor,
      "content-type": "image/png",
      "content-length": String(MAX_BYTES + 1),
    };
    const response = await app.handle(uploadRequest(body.stream, headers));

    expect(response.status).toBe(422);
    expect(errorBody.parse(await response.json()).code).toBe(FILE_ERROR_CODES.tooLarge);
    expect(body.pulled()).toBe(0);
  });

  test("a caller outside the workspace is not found before any byte is read", async () => {
    const { app } = harness();
    const body = countingBody([pngBytes(MAX_BYTES)]);
    const headers = {
      [USER_HEADER]: USERS.viewer,
      "content-type": "image/png",
      "content-length": String(MAX_BYTES),
    };
    const response = await app.handle(uploadRequest(body.stream, headers, OTHER_WS));

    expect(response.status).toBe(404);
    expect(body.pulled()).toBe(0);
  });

  test("a viewer, or a type the app does not take, is refused before any byte is read", async () => {
    const { app } = harness();
    const declared = { "content-length": String(MAX_BYTES) };
    const asViewer = countingBody([pngBytes(MAX_BYTES)]);
    const wrongType = countingBody([pngBytes(MAX_BYTES)]);
    const viewer = await app.handle(
      uploadRequest(asViewer.stream, {
        ...declared,
        [USER_HEADER]: USERS.viewer,
        "content-type": "image/png",
      }),
    );
    const html = await app.handle(
      uploadRequest(wrongType.stream, {
        ...declared,
        [USER_HEADER]: USERS.editor,
        "content-type": "text/html",
      }),
    );

    expect(viewer.status).toBe(403);
    expect(errorBody.parse(await html.json()).code).toBe(FILE_ERROR_CODES.typeNotAccepted);
    expect(asViewer.pulled() + wrongType.pulled()).toBe(0);
  });

  test("an upload must declare its length, and a body longer than declared is refused", async () => {
    const { app } = harness();
    const headers = { [USER_HEADER]: USERS.editor, "content-type": "image/png" };
    const undeclared = await app.handle(uploadRequest(countingBody([pngBytes()]).stream, headers));
    const overlong = countingBody([pngBytes(8), pngBytes(8), pngBytes(8)]);
    const lying = await app.handle(
      uploadRequest(overlong.stream, { ...headers, "content-length": "8" }),
    );

    expect(undeclared.status).toBe(422);
    expect(lying.status).toBe(422);
    expect(overlong.pulled()).toBeLessThan(4);
  });

  test("content streams back with safe headers", async () => {
    const { f, app } = harness();
    const pdf = await f.app.saveFile(editor, APP, {
      record: { kind: KIND, id: "r-1" },
      name: "Q1 report (final).pdf",
      mimeType: "application/pdf",
      bytes: pngBytes(),
    });
    f.showRecord("r-1");
    const png = await f.member.uploadFile(editor, {
      app: APP,
      name: "photo.png",
      mimeType: "image/png",
      content: bytesContent(pngBytes()),
    });

    const pdfResponse = await app.handle(asEditor(`/api/workspaces/${WS}/files/${pdf.id}/content`));
    const pngResponse = await app.handle(asEditor(`/api/workspaces/${WS}/files/${png.id}/content`));

    expect(pdfResponse.status).toBe(200);
    expect(new Uint8Array(await pdfResponse.arrayBuffer())).toEqual(pngBytes());
    expect(pdfResponse.headers.get("content-type")).toBe("application/pdf");
    expect(pdfResponse.headers.get("content-disposition")).toBe(
      "attachment; filename*=UTF-8''Q1%20report%20%28final%29.pdf",
    );
    expect(pdfResponse.headers.get("x-content-type-options")).toBe("nosniff");
    expect(pdfResponse.headers.get("content-security-policy")).toContain("sandbox");
    expect(pdfResponse.headers.get("etag")).toBe(`"${pdf.sha256}"`);
    expect(pngResponse.headers.get("content-disposition")).toStartWith("inline;");
  });

  test("another workspace's file is 404 with the standard error body", async () => {
    const { f, app } = harness();
    const theirs = await f.member.uploadFile(otherWorkspaceMember, {
      app: APP,
      name: "photo.png",
      mimeType: "image/png",
      content: bytesContent(pngBytes()),
    });
    const response = await app.handle(asEditor(`/api/workspaces/${OTHER_WS}/files/${theirs.id}`));

    expect(response.status).toBe(404);
    const body = errorBody.parse(await response.json());
    expect(body.code).toBe("not_found");
    expect(typeof body.requestId).toBe("string");
  });

  test("delete answers 204 and usage reflects it", async () => {
    const { f, app } = harness();
    const file = await f.member.uploadFile(editor, {
      app: APP,
      name: "photo.png",
      mimeType: "image/png",
      content: bytesContent(pngBytes()),
    });
    const deleted = await app.handle(
      asEditor(`/api/workspaces/${WS}/files/${file.id}`, { method: "DELETE" }),
    );
    const usage = await app.handle(asEditor(`/api/workspaces/${WS}/file_usage`));

    expect(deleted.status).toBe(204);
    expect(usageBody.parse(await usage.json()).usedBytes).toBe(0);
  });
});
