import { ConflictError, UnprocessableError } from "@anbase/errors";
import type { FileView } from "@khizana/host-sdk";
import { publishedUrl, SENT_LINKS } from "@khizana/shared/sent-links";
import type { AuditTarget } from "../../audit/core/audit-port";
import type { FileRow } from "./file-repository";
import type { UploadContent } from "./use-case-types";

export const FILE_TARGET_KIND = "file";

// @anbase/errors has no 413 or 415, so size and type refusals are 422s with their own codes.
export const FILE_ERROR_CODES = {
  tooLarge: "files.too_large",
  typeNotAccepted: "files.type_not_accepted",
  quotaExceeded: "files.quota_exceeded",
  recordFull: "files.record_full",
  uploadExpired: "files.upload_expired",
} as const;
export type FileErrorCode = (typeof FILE_ERROR_CODES)[keyof typeof FILE_ERROR_CODES];

const WILDCARD_SUBTYPE = "*";
// RFC 6838 section 4.2 restricted-name, the same rule the manifest's accept list is checked with.
const MEDIA_NAME = "[a-z0-9][a-z0-9!#$&^_.+-]{0,126}";
const MEDIA_TYPE = new RegExp(`^${MEDIA_NAME}/${MEDIA_NAME}$`);
const PARAMETER_SEPARATOR = ";";
const LAST_C0_CONTROL = 0x1f;
const DELETE_CONTROL = 0x7f;
const PATH_SEPARATORS = ["/", "\\"];
const HEX_RADIX = 16;
const HEX_BYTE_CHARS = 2;
const SHA_256 = "SHA-256";

/** The lowercase `type/subtype` without parameters, or null when it is not a media type. */
export function mediaTypeEssence(raw: string): string | null {
  const [essence = ""] = raw.split(PARAMETER_SEPARATOR);
  const normalized = essence.trim().toLowerCase();
  return MEDIA_TYPE.test(normalized) ? normalized : null;
}

export function isAccepted(accept: readonly string[], mediaType: string): boolean {
  const [topLevel] = mediaType.split("/");
  const wildcard = `${topLevel}/${WILDCARD_SUBTYPE}`;
  return accept.some((entry) => entry === mediaType || entry === wildcard);
}

export function typeNotAccepted(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "mimeType", message: "This app does not take files of this type." }],
    "This file type is not accepted.",
    undefined,
    FILE_ERROR_CODES.typeNotAccepted,
  );
}

export function tooLarge(maxBytes: number): UnprocessableError {
  return new UnprocessableError(
    [{ path: "bytes", message: `A file may be at most ${maxBytes} bytes.` }],
    "The file is too large.",
    { maxBytes },
    FILE_ERROR_CODES.tooLarge,
  );
}

export function quotaExceeded(quotaBytes: number): ConflictError {
  return new ConflictError(
    "This workspace has no room left for the file.",
    { quotaBytes },
    FILE_ERROR_CODES.quotaExceeded,
  );
}

export function recordFull(maxFiles: number): ConflictError {
  return new ConflictError(
    "This item already has the most files it can hold.",
    { maxFiles },
    FILE_ERROR_CODES.recordFull,
  );
}

export function uploadExpired(): ConflictError {
  return new ConflictError(
    "The upload took too long and was dropped; try again.",
    undefined,
    FILE_ERROR_CODES.uploadExpired,
  );
}

/** Content already in memory, such as a decoded MCP argument. */
export function bytesContent(bytes: Uint8Array): UploadContent {
  return { byteSize: bytes.byteLength, read: async () => bytes };
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

// A name is shown and sent back as a download name: no control characters, no path separators.
function isUnsafeInName(character: string): boolean {
  const code = character.charCodeAt(0);
  const isControl = code <= LAST_C0_CONTROL || code === DELETE_CONTROL;
  return isControl || PATH_SEPARATORS.includes(character);
}

export function checkedName(raw: string, maxChars: number): string {
  const name = raw.trim();
  if (name === "") throw invalid("name", "A file needs a name.");
  if (name.length > maxChars)
    throw invalid("name", `A name may be at most ${maxChars} characters.`);
  if ([...name].some(isUnsafeInName)) {
    throw invalid("name", "A name cannot hold slashes or control characters.");
  }
  return name;
}

/** No user text in the key: the name lives only in the metadata row. */
export function storageKey(workspaceId: string, app: string, fileId: string): string {
  return `ws/${workspaceId}/${app}/${fileId}`;
}

// WebCrypto takes no SharedArrayBuffer view; a plain one is re-viewed, not copied.
function digestible(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const { buffer } = bytes;
  if (buffer instanceof ArrayBuffer) {
    return new Uint8Array(buffer, bytes.byteOffset, bytes.byteLength);
  }
  return new Uint8Array(bytes);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest(SHA_256, digestible(bytes)));
  const hexBytes = Array.from(digest, (byte) =>
    byte.toString(HEX_RADIX).padStart(HEX_BYTE_CHARS, "0"),
  );
  return hexBytes.join("");
}

export function fileTarget(fileId: string): AuditTarget {
  return { kind: FILE_TARGET_KIND, id: fileId };
}

export function fileHref(webOrigin: string, workspaceId: string, fileId: string): string {
  const internal = SENT_LINKS.fileContent.internal
    .replace(":workspaceId", encodeURIComponent(workspaceId))
    .replace(":fileId", encodeURIComponent(fileId));
  return publishedUrl("fileContent", internal, webOrigin);
}

/** Only a stored file has a view; callers never show a pending one. */
export function toFileView(row: FileRow, webOrigin: string): FileView {
  return {
    id: row.id,
    record: row.record,
    name: row.name,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    sha256: row.sha256 ?? "",
    createdAt: row.createdAt.toISOString(),
    href: fileHref(webOrigin, row.workspaceId, row.id),
  };
}
