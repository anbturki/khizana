import { afterEach, describe, expect, test } from "bun:test";
import { forwardSentLink } from "./sent-link-proxy";

const WEB = "http://localhost:3960";
const VISITOR_IP = "203.0.113.7";
const FILE_HEADERS = {
  "content-type": "application/pdf",
  "content-length": "4",
  "content-disposition": "attachment; filename*=UTF-8''report.pdf",
  etag: '"abc123"',
  "cache-control": "private, max-age=300",
  "x-content-type-options": "nosniff",
  "content-security-policy": "sandbox; default-src 'none'",
} as const;

const realFetch = globalThis.fetch;
let forwarded: Request[] = [];

function answerWith(response: () => Response): void {
  forwarded = [];
  const spy = async (input: RequestInfo | URL, init?: RequestInit) => {
    forwarded.push(new Request(input, init));
    return response();
  };
  globalThis.fetch = Object.assign(spy, { preconnect: realFetch.preconnect });
}

function onlyForwarded(): Request {
  const [request] = forwarded;
  if (request === undefined) throw new Error("Nothing was forwarded.");
  return request;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("forwardSentLink", () => {
  test("a file link forwards to its content and relays every content header", async () => {
    answerWith(() => new Response("%PDF", { status: 200, headers: FILE_HEADERS }));
    const response = await forwardSentLink(new Request(`${WEB}/files/w1/f1`));

    expect(new URL(onlyForwarded().url).pathname).toBe("/api/workspaces/w1/files/f1/content");
    expect(response.status).toBe(200);
    for (const [name, value] of Object.entries(FILE_HEADERS)) {
      expect(response.headers.get(name)).toBe(value);
    }
    expect(await response.text()).toBe("%PDF");
  });

  test("an encoded body keeps no length, since fetch hands it on decoded", async () => {
    answerWith(
      () =>
        new Response("x", {
          headers: { "content-length": "99", "content-encoding": "gzip" },
        }),
    );
    const response = await forwardSentLink(new Request(`${WEB}/files/w1/f1`));
    expect(response.headers.get("content-length")).toBeNull();
    expect(response.headers.get("content-encoding")).toBeNull();
  });

  test("a one-click unsubscribe POST forwards as sent and returns the 204", async () => {
    answerWith(() => new Response(null, { status: 204 }));
    const response = await forwardSentLink(
      new Request(`${WEB}/notifications/unsubscribe?token=t1`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "cf-connecting-ip": VISITOR_IP,
          "x-real-ip": "198.51.100.1",
        },
        body: "List-Unsubscribe=One-Click",
      }),
    );

    const request = onlyForwarded();
    const target = new URL(request.url);
    expect(request.method).toBe("POST");
    expect(target.pathname).toBe("/api/notifications/unsubscribe");
    expect(target.searchParams.get("token")).toBe("t1");
    expect(await request.text()).toBe("List-Unsubscribe=One-Click");
    expect(request.headers.get("x-real-ip")).toBe(VISITOR_IP);
    expect(request.headers.get("cf-connecting-ip")).toBeNull();
    expect(response.status).toBe(204);
  });

  test("a visitor cannot choose the address the api counts them by", async () => {
    answerWith(() => new Response(null, { status: 204 }));
    await forwardSentLink(
      new Request(`${WEB}/notifications/unsubscribe?token=t1`, {
        method: "POST",
        headers: { "x-real-ip": "198.51.100.1" },
      }),
    );
    expect(onlyForwarded().headers.get("x-real-ip")).toBeNull();
  });

  test("a relative redirect goes to the configured address, not the one the server listens on", async () => {
    const configured = process.env.WEB_APP_URL;
    process.env.WEB_APP_URL = "https://home.example.com";
    try {
      answerWith(() => new Response(null, { status: 302, headers: { location: "/" } }));
      const response = await forwardSentLink(
        new Request("http://0.0.0.0:3960/auth/callback/google?code=c1&state=s1"),
      );
      expect(response.headers.get("location")).toBe("https://home.example.com/");
    } finally {
      if (configured === undefined) delete process.env.WEB_APP_URL;
      else process.env.WEB_APP_URL = configured;
    }
  });

  test("a path with nothing published is not found and forwards nothing", async () => {
    answerWith(() => new Response(null, { status: 500 }));
    const response = await forwardSentLink(new Request(`${WEB}/files/w1`));
    expect(response.status).toBe(404);
    expect(forwarded).toHaveLength(0);
  });
});
