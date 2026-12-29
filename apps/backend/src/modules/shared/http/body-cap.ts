const BODY_METHODS = ["POST", "PATCH", "PUT"];

export interface BodyCap {
  /** onRequest runs for every route of the app, so the cap checks the path itself. */
  readonly path: RegExp;
  readonly maxBytes: number;
  readonly tooLarge: () => Error;
}

async function exceedsCap(body: ReadableStream<Uint8Array> | null, maxBytes: number) {
  if (body === null) return false;
  const reader = body.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return false;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return true;
    }
  }
}

// RFC 9110 8.6: Content-Length is 1*DIGIT. `Number("")` is 0 and `Number(" 1e9 ")` parses, so
// anything but plain digits is treated as no length and the body is counted instead.
const DECLARED_LENGTH = /^\d+$/;

/**
 * A well-formed declared length is compared directly; any other body is counted as it streams
 * from a clone, so a chunked or oddly labelled request cannot skip the cap.
 */
export async function refuseOversizedBody(request: Request, cap: BodyCap): Promise<void> {
  if (!BODY_METHODS.includes(request.method)) return;
  if (!cap.path.test(new URL(request.url).pathname)) return;
  const header = request.headers.get("content-length") ?? "";
  const tooLarge = DECLARED_LENGTH.test(header)
    ? Number(header) > cap.maxBytes
    : await exceedsCap(request.clone().body, cap.maxBytes);
  if (tooLarge) throw cap.tooLarge();
}
