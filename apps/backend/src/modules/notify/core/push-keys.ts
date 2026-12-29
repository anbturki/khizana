// RFC 8291 section 3: the browser's key is an uncompressed P-256 point and its auth secret 16 bytes.
const UNCOMPRESSED_POINT_BYTES = 65;
const UNCOMPRESSED_POINT_PREFIX = 0x04;
const AUTH_SECRET_BYTES = 16;
const BASE64URL = /^[A-Za-z0-9_-]*={0,2}$/;
const STANDARD_ALPHABET: Readonly<Record<string, string>> = { "-": "+", _: "/" };

/** Null for anything that is not base64url; padding is optional. */
export function base64UrlBytes(value: string): Uint8Array | null {
  if (!BASE64URL.test(value)) return null;
  const standard = value.replace(/[-_]/g, (char) => STANDARD_ALPHABET[char] ?? char);
  try {
    return Uint8Array.from(atob(standard), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

export function isP256PublicKey(value: string): boolean {
  const bytes = base64UrlBytes(value);
  return bytes?.length === UNCOMPRESSED_POINT_BYTES && bytes[0] === UNCOMPRESSED_POINT_PREFIX;
}

export function isPushAuthSecret(value: string): boolean {
  return base64UrlBytes(value)?.length === AUTH_SECRET_BYTES;
}
