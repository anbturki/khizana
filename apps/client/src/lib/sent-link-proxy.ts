import { internalUrlFor, publishedLocation } from "@khizana/shared/sent-links";

const apiOrigin = process.env.API_INTERNAL_URL ?? "http://localhost:3961";

const apiOrigins = [new URL(apiOrigin).origin];

// fetch decodes an encoded body, so its length only holds for an unencoded one.
const CONTENT_LENGTH = "content-length";
const CONTENT_ENCODING = "content-encoding";
const VISITOR_IP_HEADER = "cf-connecting-ip";
// On a same-zone Worker subrequest Cloudflare sets the api's cf-connecting-ip
// from x-real-ip, which the Worker controls, so it is set from the visitor's
// own address and never copied from the request.
const FORWARDED_IP_HEADER = "x-real-ip";
const DROPPED_REQUEST_HEADERS = [
  "host",
  "connection",
  CONTENT_LENGTH,
  VISITOR_IP_HEADER,
  FORWARDED_IP_HEADER,
] as const;
const RELAYED_RESPONSE_HEADERS = [
  "content-type",
  "content-disposition",
  "content-security-policy",
  "x-content-type-options",
  "cache-control",
  "etag",
  "retry-after",
] as const;
const BODYLESS_METHODS: readonly string[] = ["GET", "HEAD"];
const NOT_FOUND = 404;

function forwardedHeaders(incoming: Headers): Headers {
  const headers = new Headers(incoming);
  for (const name of DROPPED_REQUEST_HEADERS) headers.delete(name);
  const visitorIp = incoming.get(VISITOR_IP_HEADER);
  if (visitorIp !== null) headers.set(FORWARDED_IP_HEADER, visitorIp);
  return headers;
}

/**
 * Serves a published path by forwarding it to the internal endpoint.
 * redirect: "manual" hands the upstream redirect back unfollowed, so the
 * browser gets its status and every Set-Cookie unchanged. better-auth builds
 * its redirects on its own baseURL, an api origin, so a Location is moved
 * onto the web origin.
 */
export async function forwardSentLink(request: Request): Promise<Response> {
  const target = internalUrlFor(request.url, apiOrigin);
  if (target === null) return new Response(null, { status: NOT_FOUND });

  const headers = forwardedHeaders(request.headers);
  const body = BODYLESS_METHODS.includes(request.method) ? undefined : await request.arrayBuffer();
  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body,
    redirect: "manual",
  });

  const relayed = new Headers();
  for (const name of RELAYED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) relayed.set(name, value);
  }
  const length = upstream.headers.get(CONTENT_LENGTH);
  if (length !== null && !upstream.headers.has(CONTENT_ENCODING)) {
    relayed.set(CONTENT_LENGTH, length);
  }
  const location = upstream.headers.get("location");
  if (location !== null) {
    // In a container request.url is the address the server listens on, not the visitor's.
    const webOrigin = process.env.WEB_APP_URL || new URL(request.url).origin;
    relayed.set("location", publishedLocation(location, apiOrigins, webOrigin));
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    relayed.append("set-cookie", cookie);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: relayed,
  });
}
