import { UnprocessableError } from "@anbase/errors";
import {
  type HostLimits,
  OPERATION_ACCESS,
  PLATFORM_APP,
  type ResourceRef,
} from "@khizana/shared/host";
import { z } from "zod";
import { bytesContent, FILE_ERROR_CODES, FILE_TARGET_KIND } from "../../../files/core/file-rules";
import type { FileUseCases } from "../../../files/core/use-case-types";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { appIdParam } from "./tool-params";

export const FILE_TOOL_NAMES = {
  upload: "platform_upload_file",
  get: "platform_get_file",
  read: "platform_read_file",
  delete: "platform_delete_file",
  usage: "platform_get_file_usage",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;
const FILE_ID_MAX_CHARS = 128;
const MIME_TYPE_MAX_CHARS = 255;
const BYTES_PER_MEGABYTE = 1_048_576;
const MS_PER_HOUR = 3_600_000;
const BASE64_CHUNK_BYTES = 0x8000;
const CONTENT_FIELD = "contentBase64";
const FILE_ID_FIELD = "fileId";

export interface FileToolDeps {
  readonly files: FileUseCases;
  readonly limits: HostLimits;
}

const fileIdParam = z.string().min(1).max(FILE_ID_MAX_CHARS).describe("The file's id.");

const fileView = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int(),
  sha256: z.string(),
  createdAt: z.string(),
  href: z.string().describe("The web address where the user can open the file."),
  record: z
    .object({ kind: z.string(), id: z.string() })
    .nullable()
    .describe("The app item the file is attached to; null until an app takes it."),
});

function fileRef(id: string): ResourceRef {
  return { app: PLATFORM_APP, kind: FILE_TARGET_KIND, id };
}

function megabytes(bytes: number): string {
  return `${Number((bytes / BYTES_PER_MEGABYTE).toFixed(1))} MB`;
}

function maxBase64Chars(bytes: number): number {
  return 4 * Math.ceil(bytes / 3);
}

function uploadTooLargeMessage(maxBytes: number): string {
  return `Files over ${megabytes(maxBytes)} cannot be uploaded through an agent.`;
}

function readTooLargeMessage(maxBytes: number): string {
  return `Files over ${megabytes(maxBytes)} cannot be read through an agent; share its href instead.`;
}

function tooLarge(path: string, message: string): UnprocessableError {
  const issues = [{ path, message }];
  return new UnprocessableError(
    issues,
    "The file is too large.",
    undefined,
    FILE_ERROR_CODES.tooLarge,
  );
}

function decodeBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  // Spreading a whole buffer into fromCharCode passes the engine's argument-count limit.
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK_BYTES) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK_BYTES));
  }
  return btoa(binary);
}

function upload(deps: FileToolDeps): McpTool {
  const { limits } = deps;
  const maxBytes = limits.fileMcpMaxBytes;
  return defineTool(
    PLATFORM_APP,
    {
      name: FILE_TOOL_NAMES.upload,
      title: "Upload a file",
      description:
        "Stores a file the user gave you, for one app to attach to one of its items. Send the " +
        `bytes as base64, at most ${megabytes(maxBytes)}. Use it when the user asks an app to ` +
        "keep a file, then pass the returned id to that app's tool that takes a file. A file no " +
        `app takes within ${limits.fileStagedTtlMs / MS_PER_HOUR} hours is removed.`,
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z
        .object({
          app: appIdParam.describe("The app the file is for."),
          name: z.string().min(1).max(limits.fileNameChars).describe("Such as receipt.pdf."),
          mimeType: z
            .string()
            .min(1)
            .max(MIME_TYPE_MAX_CHARS)
            .describe("The file's media type, such as application/pdf."),
          contentBase64: z
            .base64()
            .max(maxBase64Chars(maxBytes), uploadTooLargeMessage(maxBytes))
            .describe("The file's bytes, base64 encoded."),
        })
        .strict(),
      output: fileView,
    },
    async (ctx, input) => {
      const bytes = decodeBase64(input.contentBase64);
      if (bytes.byteLength > maxBytes) {
        throw tooLarge(CONTENT_FIELD, uploadTooLargeMessage(maxBytes));
      }
      const file = await deps.files.uploadFile(ctx.call, {
        app: input.app,
        name: input.name,
        mimeType: input.mimeType,
        content: bytesContent(bytes),
      });
      return { output: file, refs: [fileRef(file.id)] };
    },
  );
}

function get(deps: FileToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: FILE_TOOL_NAMES.get,
      title: "Show a file",
      description:
        "Shows one file's details: name, type, size, the item it is attached to, and href, the " +
        "web address where the user can open it. Use it before " +
        `${FILE_TOOL_NAMES.read}: it costs a fraction of reading the content, and href is often ` +
        "all the user needs.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({ fileId: fileIdParam }).strict(),
      output: fileView,
    },
    async (ctx, input) => {
      const file = await deps.files.getFile(ctx.call, input.fileId);
      return { output: file, refs: [fileRef(file.id)] };
    },
  );
}

function read(deps: FileToolDeps): McpTool {
  const maxBytes = deps.limits.fileMcpMaxBytes;
  return defineTool(
    PLATFORM_APP,
    {
      name: FILE_TOOL_NAMES.read,
      title: "Read a file",
      description:
        `Returns one file's content as base64, for files up to ${megabytes(maxBytes)}. Use it ` +
        "only when you need the bytes themselves, such as to read a text file; to show the user " +
        `a file, give them href from ${FILE_TOOL_NAMES.get} instead.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({ fileId: fileIdParam }).strict(),
      output: z.object({ file: fileView, contentBase64: z.string() }),
    },
    async (ctx, input) => {
      const content = await deps.files.readFile(ctx.call, input.fileId);
      if (content.file.byteSize > maxBytes) {
        await content.stream.cancel();
        throw tooLarge(FILE_ID_FIELD, readTooLargeMessage(maxBytes));
      }
      const bytes = new Uint8Array(await new Response(content.stream).arrayBuffer());
      if (bytes.byteLength > maxBytes) throw tooLarge(FILE_ID_FIELD, readTooLargeMessage(maxBytes));
      const output = { file: content.file, contentBase64: encodeBase64(bytes) };
      return { output, refs: [fileRef(content.file.id)] };
    },
  );
}

function remove(deps: FileToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: FILE_TOOL_NAMES.delete,
      title: "Delete an upload",
      description:
        "Deletes a file you uploaded that no app has taken yet. Use it when the user changes " +
        "their mind about an upload; a file an app has attached is removed through that app. " +
        "Needs confirm: true.",
      access: WRITE,
      destructive: true,
      idempotent: true,
      input: z.object({ fileId: fileIdParam, confirm: z.literal(true) }).strict(),
      output: z.object({ id: z.string(), deleted: z.boolean() }),
    },
    async (ctx, input) => {
      await deps.files.deleteFile(ctx.call, input.fileId);
      return { output: { id: input.fileId, deleted: true }, refs: [fileRef(input.fileId)] };
    },
  );
}

function usage(deps: FileToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: FILE_TOOL_NAMES.usage,
      title: "File storage used",
      description:
        "Shows how much file storage this workspace uses and its quota, in bytes. Use it when an " +
        "upload is refused for space, or the user asks how much room is left.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({ usedBytes: z.number().int(), quotaBytes: z.number().int() }),
    },
    async (ctx) => ({ output: await deps.files.fileUsage(ctx.call), refs: [] }),
  );
}

export function createFileTools(deps: FileToolDeps): readonly McpTool[] {
  return [upload(deps), get(deps), read(deps), remove(deps), usage(deps)];
}
