const KEY_BYTES = 32;

/** Base64 of 32 random bytes, the shape of every host secret. */
export function testCursorKey(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(KEY_BYTES))).toString("base64");
}
