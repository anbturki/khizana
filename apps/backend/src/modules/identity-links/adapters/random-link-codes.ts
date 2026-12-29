import type { LinkCodes } from "../application/link-codes";

// 128 random bits as unpadded base64url: 22 characters, inside the deep-link parameter's
// 64 characters of A-Z a-z 0-9 _ - (core.telegram.org/bots/features#deep-linking).
const CODE_BYTES = 16;
const CODE_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const SHA_256 = "SHA-256";
const HEX_RADIX = 16;
const HEX_BYTE_CHARS = 2;
const BASE64URL_REPLACEMENTS: Readonly<Record<string, string>> = { "+": "-", "/": "_" };

function toBase64Url(bytes: Uint8Array): string {
  const binary = String.fromCharCode(...bytes);
  return btoa(binary)
    .replace(/[+/]/g, (char) => BASE64URL_REPLACEMENTS[char] ?? char)
    .replace(/=+$/, "");
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(HEX_RADIX).padStart(HEX_BYTE_CHARS, "0"))
    .join("");
}

/** Web Crypto only, so it runs the same in Bun and in a Worker. */
export function createRandomLinkCodes(): LinkCodes {
  return {
    generate() {
      return toBase64Url(crypto.getRandomValues(new Uint8Array(CODE_BYTES)));
    },
    async digest(code) {
      const bytes = new TextEncoder().encode(code);
      return toHex(await crypto.subtle.digest(SHA_256, bytes));
    },
    isWellFormed(code) {
      return CODE_PATTERN.test(code);
    },
  };
}
