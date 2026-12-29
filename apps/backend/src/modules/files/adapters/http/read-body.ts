import { invalid } from "../../core/file-rules";

function lengthMismatch() {
  return invalid("bytes", "The upload does not match its declared length.");
}

/**
 * Reads exactly the declared number of bytes into one buffer of that size, so a body is never held
 * twice, and refuses the moment it runs past or ends short of its declared length.
 */
export async function readDeclaredBody(request: Request, byteSize: number): Promise<Uint8Array> {
  const body = new Uint8Array(byteSize);
  if (request.body === null) {
    if (byteSize) throw lengthMismatch();
    return body;
  }
  const reader = request.body.getReader();
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.byteLength > byteSize) {
      await reader.cancel();
      throw lengthMismatch();
    }
    body.set(value, offset);
    offset += value.byteLength;
  }
  if (offset !== byteSize) throw lengthMismatch();
  return body;
}
