import { cookies, headers } from "next/headers";
import { apiBinding, fetchApi } from "./api-binding";

const LOCAL_API_ORIGIN = "http://localhost:3961";

// Without the visitor's address the api counts every page load against one shared limit.
const FORWARDED_FOR_HEADER = "x-forwarded-for";

// Server components call the api directly, forwarding the browser's cookies.
// On Workers a same-zone fetch cannot reach the api's route: that deploy needs a
// service binding as the fetcher (@anbase/next's session reader takes one).
export function apiOrigin(): string {
  return process.env.API_INTERNAL_URL ?? LOCAL_API_ORIGIN;
}

export async function cookieHeader(): Promise<string> {
  return (await cookies()).toString();
}

/** `outgoing`, plus the visitor's address; no other incoming header. */
export function withVisitorHeaders(outgoing: HeadersInit | undefined, incoming: Headers): Headers {
  const forwarded = new Headers(outgoing);
  const address = incoming.get(FORWARDED_FOR_HEADER);
  if (address !== null) forwarded.set(FORWARDED_FOR_HEADER, address);
  return forwarded;
}

/** A fetch to the api on behalf of the visitor whose request is being rendered. */
export async function fetchAsVisitor(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const forwarded = withVisitorHeaders(init?.headers, await headers());
  return fetchApi(apiBinding(), input, { ...init, headers: forwarded });
}

/** GET a JSON body from the api as the signed-in user; null on any non-2xx answer. */
export async function getAsUser(path: string, query?: Record<string, string>): Promise<unknown> {
  const cookie = await cookieHeader();
  if (cookie === "") return null;
  const url = new URL(path, apiOrigin());
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const response = await fetchAsVisitor(url, { headers: { cookie }, cache: "no-store" });
  if (!response.ok) return null;
  return response.json();
}
