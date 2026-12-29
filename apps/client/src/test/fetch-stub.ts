export interface StubbedCall {
  readonly url: string;
  readonly method: string;
  readonly body: unknown;
}

export type StubHandler = (call: StubbedCall) => Response | Promise<Response>;

const realFetch = globalThis.fetch;
let active: StubHandler | null = null;
let calls: StubbedCall[] = [];

async function dispatch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (active === null) return realFetch(input, init);
  const request = new Request(input, init);
  const text = await request.text();
  const call = {
    url: request.url,
    method: request.method,
    body: text === "" ? undefined : JSON.parse(text),
  };
  calls.push(call);
  return active(call);
}

// Installed once, before any client module loads: the auth client keeps the
// fetch it saw at creation, so swapping globalThis.fetch per test misses it.
export function installFetchDispatcher(): void {
  globalThis.fetch = Object.assign(dispatch, { preconnect: realFetch.preconnect });
}

export function resetFetchStub(): void {
  active = null;
  calls = [];
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Answers every fetch with `handler` until the test ends; returns the call log. */
export function stubFetch(handler: StubHandler): StubbedCall[] {
  active = handler;
  calls = [];
  return calls;
}
