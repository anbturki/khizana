import { HTTP_STATUS, JSON_RPC_ERRORS } from "./protocol";

export type BodyRead =
  | { readonly ok: true; readonly value: unknown }
  | {
      readonly ok: false;
      readonly status: number;
      readonly code: number;
      readonly message: string;
    };

const TOO_LARGE: BodyRead = {
  ok: false,
  status: HTTP_STATUS.payloadTooLarge,
  code: JSON_RPC_ERRORS.invalidRequest,
  message: "The request body is too large.",
};

const NOT_JSON: BodyRead = {
  ok: false,
  status: HTTP_STATUS.badRequest,
  code: JSON_RPC_ERRORS.parseError,
  message: "The request body is not JSON.",
};

const CONTENT_LENGTH = "content-length";

// Streamed with a running count, so a chunked body without a Content-Length cannot exceed the cap.
async function readCapped(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  const reader = request.body?.getReader();
  if (reader === undefined) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function readJsonBody(request: Request, maxBytes: number): Promise<BodyRead> {
  const declared = Number(request.headers.get(CONTENT_LENGTH) ?? 0);
  if (declared > maxBytes) return TOO_LARGE;
  const bytes = await readCapped(request, maxBytes);
  if (bytes === null) return TOO_LARGE;
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return NOT_JSON;
  }
}
