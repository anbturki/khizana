import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

const incoming = { headers: new Headers(), cookie: "" };

mock.module("next/headers", () => ({
  headers: async () => incoming.headers,
  cookies: async () => ({ toString: () => incoming.cookie }),
}));

const { getAsUser, withVisitorHeaders } = await import("./api-origin");
const { getSignedInUser } = await import("./session");
const { getSignInMethods } = await import("@/features/session/server");

const FORWARDED_FOR = "x-forwarded-for";
const COOKIE = "khizana.session_token=abc";
const VISITOR_HEADERS = {
  cookie: COOKIE,
  authorization: "Bearer someone-else",
  host: "khizana.example.test",
  "x-forwarded-for": "203.0.113.7",
};
const SESSION = {
  session: { expiresAt: "2999-01-01T00:00:00.000Z" },
  user: { id: "u1", name: "Sam", email: "sam@example.test", image: null },
};

interface SentRequest {
  readonly url: string;
  readonly headers: Headers;
}

const realFetch = globalThis.fetch;
let sent: SentRequest[] = [];

function answerWith(body: unknown) {
  const fake = async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  };
  globalThis.fetch = Object.assign(fake, { preconnect: realFetch.preconnect });
}

function headerNames(headers: Headers): string[] {
  return [...headers.keys()].sort();
}

beforeEach(() => {
  sent = [];
  incoming.headers = new Headers(VISITOR_HEADERS);
  incoming.cookie = COOKIE;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("withVisitorHeaders", () => {
  test("adds the visitor's address, and copies nothing else from the visitor's request", () => {
    const forwarded = withVisitorHeaders({ cookie: COOKIE }, new Headers(VISITOR_HEADERS));
    expect(headerNames(forwarded)).toEqual(["cookie", FORWARDED_FOR]);
    expect(forwarded.get(FORWARDED_FOR)).toBe("203.0.113.7");
  });

  test("without an address on the visitor's request, the outgoing headers stay as they were", () => {
    const visitor = new Headers({ cookie: COOKIE, authorization: "Bearer someone-else" });
    const forwarded = withVisitorHeaders({ cookie: COOKIE }, visitor);
    expect(headerNames(forwarded)).toEqual(["cookie"]);
  });
});

describe("api calls made while rendering for the visitor", () => {
  test("getAsUser sends the cookies and the address, and no other incoming header", async () => {
    answerWith([]);
    await getAsUser("/api/auth/organization/list");
    expect(sent).toHaveLength(1);
    const [request] = sent;
    expect(headerNames(request?.headers ?? new Headers())).toEqual(["cookie", FORWARDED_FOR]);
    expect(request?.headers.get("cookie")).toBe(COOKIE);
  });

  test("the session check carries the address too", async () => {
    answerWith(SESSION);
    expect(await getSignedInUser()).toMatchObject({ id: "u1" });
    const [request] = sent;
    expect(request?.url).toEndWith("/api/auth/get-session");
    expect(headerNames(request?.headers ?? new Headers())).toEqual(["cookie", FORWARDED_FOR]);
  });

  test("a visitor with no cookies is signed out without a call", async () => {
    answerWith(SESSION);
    incoming.cookie = "";
    expect(await getAsUser("/api/auth/organization/list")).toBeNull();
    expect(sent).toHaveLength(0);
  });
});

describe("getSignInMethods", () => {
  test("asks as the visitor: the cookie and the address, nothing else", async () => {
    answerWith({ methods: ["email_otp"] });

    expect(await getSignInMethods()).toEqual(["email_otp"]);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toEndWith("/api/auth/sign-in-methods");
    expect(headerNames(sent[0]?.headers ?? new Headers())).toEqual(["cookie", FORWARDED_FOR]);
  });

  test("with no cookie it still sends the address", async () => {
    incoming.cookie = "";
    answerWith({ methods: ["email_otp"] });

    await getSignInMethods();

    expect(headerNames(sent[0]?.headers ?? new Headers())).toEqual([FORWARDED_FOR]);
  });
});
