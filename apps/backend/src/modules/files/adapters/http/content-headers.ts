import type { FileView } from "@khizana/host-sdk";
import { INLINE_FILE_TYPES } from "@khizana/shared/host";

const DISPOSITION = { inline: "inline", attachment: "attachment" } as const;
const CACHE_CONTROL = "private, max-age=300";
// The response is a document of its own when opened directly: no script, no plugins, no fetches.
const CONTENT_SECURITY_POLICY = "sandbox; default-src 'none'";
// RFC 5987 attr-char leaves these out, though encodeURIComponent keeps them.
const NON_ATTR_CHARS = /['()*]/g;
const HEX_RADIX = 16;

function isInline(mimeType: string): boolean {
  return INLINE_FILE_TYPES.some((type) => type === mimeType);
}

function encodedFilename(name: string): string {
  return encodeURIComponent(name).replace(
    NON_ATTR_CHARS,
    (character) => `%${character.charCodeAt(0).toString(HEX_RADIX).toUpperCase()}`,
  );
}

/** Safe to open from the published link: only known media types render in place. */
export function contentHeaders(file: FileView): Headers {
  const disposition = isInline(file.mimeType) ? DISPOSITION.inline : DISPOSITION.attachment;
  return new Headers({
    "content-type": file.mimeType,
    "content-length": String(file.byteSize),
    "content-disposition": `${disposition}; filename*=UTF-8''${encodedFilename(file.name)}`,
    etag: `"${file.sha256}"`,
    "cache-control": CACHE_CONTROL,
    "x-content-type-options": "nosniff",
    "content-security-policy": CONTENT_SECURITY_POLICY,
  });
}
