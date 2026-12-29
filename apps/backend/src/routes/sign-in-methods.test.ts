import { afterAll, describe, expect, test } from "bun:test";
import { AUTH_METHODS, type AuthMethod, signInMethodsSchema } from "@khizana/shared/schemas";
import { createAuth } from "../lib/auth";
import { API_ORIGIN, get, post, watchOutbox } from "./testing/auth-flows";

const outbox = watchOutbox();
const NOT_FOUND = 404;
const allOff = createAuth({ methods: { methods: [], google: null } });
const codeOnly = createAuth({ methods: { methods: [AUTH_METHODS.emailOtp], google: null } });

afterAll(() => {
  outbox.restore();
});

describe("methods that are off", () => {
  const OFF_ENDPOINTS: ReadonlyArray<readonly [AuthMethod, string, string, unknown]> = [
    [
      AUTH_METHODS.google,
      "POST",
      "/api/auth/sign-in/social",
      { provider: "google", callbackURL: "/" },
    ],
    [AUTH_METHODS.google, "GET", "/api/auth/callback/google?code=x&state=y", undefined],
    [
      AUTH_METHODS.emailOtp,
      "POST",
      "/api/auth/email-otp/send-verification-otp",
      { email: "a@example.test", type: "sign-in" },
    ],
    [
      AUTH_METHODS.emailOtp,
      "POST",
      "/api/auth/sign-in/email-otp",
      { email: "a@example.test", otp: "000000" },
    ],
    [
      AUTH_METHODS.magicLink,
      "POST",
      "/api/auth/sign-in/magic-link",
      { email: "a@example.test", callbackURL: "/" },
    ],
    [
      AUTH_METHODS.magicLink,
      "GET",
      "/api/auth/magic-link/verify?token=x&callbackURL=%2F",
      undefined,
    ],
  ];

  function requestTo(method: string, path: string, body: unknown): Request {
    const init: RequestInit =
      body === undefined
        ? { method }
        : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    return new Request(`${API_ORIGIN}${path}`, init);
  }

  test.each(OFF_ENDPOINTS)("%s off: %s %s is not found", async (_method, verb, path, body) => {
    const response = await allOff.handler(requestTo(verb, path, body));
    expect(response.status).toBe(NOT_FOUND);
  });

  test.each(OFF_ENDPOINTS)("control: %s on: %s %s answers", async (_method, verb, path, body) => {
    const response = verb === "POST" ? (await post(path, body)).status : (await get(path)).status;
    expect(response).not.toBe(NOT_FOUND);
  });
});

describe("the sign-in methods the screen may offer", () => {
  test("name exactly the methods that are on", async () => {
    const response = await codeOnly.handler(new Request(`${API_ORIGIN}/api/auth/sign-in-methods`));
    expect(signInMethodsSchema.parse(await response.json())).toEqual({
      methods: [AUTH_METHODS.emailOtp],
    });

    const defaults = await get("/api/auth/sign-in-methods");
    expect(signInMethodsSchema.parse(await defaults.json()).methods).toEqual(
      expect.arrayContaining([AUTH_METHODS.emailOtp, AUTH_METHODS.magicLink]),
    );
  });
});
