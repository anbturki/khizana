import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface ApiBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

function isApiBinding(value: unknown): value is ApiBinding {
  return typeof value === "object" && value !== null && "fetch" in value;
}

/**
 * The api Worker's service binding; null outside a production build. `next dev` binds the name to a
 * Worker that is not running, and that answers 503 instead of throwing.
 */
export function apiBinding(): ApiBinding | null {
  if (process.env.NODE_ENV !== "production") return null;
  try {
    const binding: unknown = Reflect.get(getCloudflareContext().env, "API");
    return isApiBinding(binding) ? binding : null;
  } catch {
    return null;
  }
}

// In development the api restarts on every source change and answers nothing until it is back.
// A refused connection never reached the api, so any method may retry it; a reset connection may
// have carried the request, so only reads retry that.
const DEV_RESTART_RETRY_DELAYS_MS = [200, 500, 1000, 2000, 3000, 4000, 5000] as const;
const REFUSED = "ECONNREFUSED";
const RESET_CODES: readonly unknown[] = ["UND_ERR_SOCKET", "ECONNRESET"];
const READ_METHODS: readonly string[] = ["GET", "HEAD"];

function restartRetryDelays(): readonly number[] {
  if (process.env.NODE_ENV === "production") return [];
  return DEV_RESTART_RETRY_DELAYS_MS;
}

function errorCode(error: unknown): unknown {
  if (!(error instanceof Error)) return undefined;
  const cause: unknown = error.cause;
  if (typeof cause !== "object" || cause === null || !("code" in cause)) return undefined;
  return cause.code;
}

function methodOf(input: RequestInfo | URL, init: RequestInit): string {
  if (init.method !== undefined) return init.method.toUpperCase();
  if (input instanceof Request) return input.method.toUpperCase();
  return "GET";
}

function isRetryable(error: unknown, method: string): boolean {
  const code = errorCode(error);
  if (code === REFUSED) return true;
  return RESET_CODES.includes(code) && READ_METHODS.includes(method);
}

// Next memoizes a GET for the length of a render, a failed one included, so a retry in the same
// render only gets the same failure back; a signal of its own opts a retry out of that
// (https://github.com/vercel/next.js/blob/canary/packages/next/src/server/lib/dedupe-fetch.ts).
async function fetchThroughRestart(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  const method = methodOf(input, init);
  let failure: unknown;
  try {
    return await fetch(input, init);
  } catch (error) {
    if (!isRetryable(error, method)) throw error;
    failure = error;
  }
  for (const delay of restartRetryDelays()) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      return await fetch(input, { ...init, signal: init.signal ?? new AbortController().signal });
    } catch (error) {
      if (!isRetryable(error, method)) throw error;
      failure = error;
    }
  }
  throw failure;
}

/**
 * Sends a request to the api through its service binding. A binding that is missing or fails to
 * deliver falls back to the public URL, so a page never depends on the binding being there.
 */
export async function fetchApi(
  binding: ApiBinding | null,
  input: RequestInfo | URL,
  init: RequestInit,
): Promise<Response> {
  if (binding === null) return fetchThroughRestart(input, init);
  try {
    return await binding.fetch(input, init);
  } catch {
    return fetchThroughRestart(input, init);
  }
}
