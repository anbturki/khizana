import { ApiError } from "@anbase/query";
import type { OperationFetcher } from "@khizana/host-sdk";
import { z } from "zod";
import type { ContractResponse } from "./contract-fetch";

const JSON_HEADERS = { "content-type": "application/json" } as const;
const errorBodySchema = z.object({
  message: z.string().min(1),
  code: z.string().optional(),
  retryAfterMs: z.number().int().min(0).optional(),
});

/** A refused operation call; a rate-limited one says how long to wait when the host knows. */
export class OperationError extends ApiError {
  readonly retryAfterMs: number | undefined;

  constructor(message: string, status: number, code?: string, retryAfterMs?: number) {
    super(message, { status, code });
    this.name = "OperationError";
    this.retryAfterMs = retryAfterMs;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The host's error body carries a member-facing message; anything else falls back to the status. */
function failureOf(status: number, text: string): OperationError {
  const body = errorBodySchema.safeParse(parseJson(text));
  if (!body.success) return new OperationError(`The request failed (${status}).`, status);
  const { message, code, retryAfterMs } = body.data;
  return new OperationError(message, status, code, retryAfterMs);
}

/** Sends a bundled app's operation call to the host, same origin, with the member's cookie. */
export const fetchOperation: OperationFetcher = async ({ method, path, body }) => {
  const hasBody = body !== undefined;
  const response = await fetch(path, {
    method,
    headers: hasBody ? JSON_HEADERS : undefined,
    body: hasBody ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  const text = await response.text();
  if (!response.ok) throw failureOf(response.status, text);
  return text === "" ? null : JSON.parse(text);
};

/** Puts an operation result in the Eden shape the query hooks unwrap. */
export async function wrapOperation<T>(work: Promise<T>): Promise<ContractResponse<T>> {
  return { data: await work, error: null };
}
