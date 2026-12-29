import { afterAll, describe, expect, test } from "bun:test";
import { account, database } from "@khizana/db";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { and, eq } from "drizzle-orm";
import {
  API_ORIGIN,
  post,
  signInWithEmailCode,
  testAddresses,
  userIdOf,
  watchOutbox,
} from "./testing/auth-flows";

const outbox = watchOutbox();
const addresses = testAddresses("password-closed");
const PASSWORD = "correct-horse-battery";
const CREDENTIAL_PROVIDER = "credential";

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

const PASSWORD_ROUTES = [
  {
    path: "/api/auth/sign-in/email",
    body: { email: "someone@example.com", password: PASSWORD },
    code: "EMAIL_PASSWORD_DISABLED",
  },
  {
    path: "/api/auth/sign-up/email",
    body: { email: "someone@example.com", password: PASSWORD, name: "Someone" },
    code: "EMAIL_PASSWORD_SIGN_UP_DISABLED",
  },
  {
    path: "/api/auth/request-password-reset",
    body: { email: "someone@example.com" },
    code: "RESET_PASSWORD_DISABLED",
  },
  {
    path: "/api/auth/reset-password",
    body: { newPassword: PASSWORD, token: "guessed-token" },
    code: "INVALID_TOKEN",
  },
] as const;

const REMOVED_PASSWORD_ROUTES = [
  "/api/auth/email-otp/request-password-reset",
  "/api/auth/forget-password/email-otp",
  "/api/auth/email-otp/reset-password",
] as const;

const NOT_FOUND = 404;

describe("email/password auth is disabled", () => {
  for (const route of PASSWORD_ROUTES) {
    test(`POST ${route.path} is rejected`, async () => {
      const response = await post(route.path, route.body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: route.code });
    });
  }

  for (const path of REMOVED_PASSWORD_ROUTES) {
    test(`POST ${path} is not found`, async () => {
      const response = await post(path, { email: "someone@example.com", otp: "000000" });
      expect(response.status).toBe(NOT_FOUND);
    });
  }

  test("control: a sibling email-code route of the same plugin is mounted", async () => {
    const response = await post("/api/auth/email-otp/check-verification-otp", {});
    expect(response.status).not.toBe(NOT_FOUND);
  });

  test("a signed-in passwordless user cannot set, change or check a password", async () => {
    const address = addresses.next();
    const cookie = await signInWithEmailCode(outbox, address);

    const changed = await post(
      "/api/auth/change-password",
      { newPassword: PASSWORD, currentPassword: PASSWORD },
      cookie,
    );
    expect(changed.body).toMatchObject({ code: "CREDENTIAL_ACCOUNT_NOT_FOUND" });

    const checked = await post("/api/auth/verify-password", { password: PASSWORD }, cookie);
    expect(checked.body).toMatchObject({ code: "INVALID_PASSWORD" });

    const credentials = await database.db
      .select()
      .from(account)
      .where(
        and(
          eq(account.providerId, CREDENTIAL_PROVIDER),
          eq(account.userId, await userIdOf(address)),
        ),
      );
    expect(credentials).toHaveLength(0);
  });
});

describe("control: the same requests succeed where email/password is on", () => {
  const withPasswords = betterAuth({
    baseURL: API_ORIGIN,
    secret: "control-instance-secret-not-used-outside-this-test",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    emailAndPassword: { enabled: true },
    logger: { disabled: true },
  });

  test("sign-up, then sign-in with a password", async () => {
    for (const path of ["/api/auth/sign-up/email", "/api/auth/sign-in/email"]) {
      const response = await withPasswords.handler(
        new Request(`${API_ORIGIN}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "control@example.test", password: PASSWORD, name: "C" }),
        }),
      );
      expect(response.status).toBe(200);
    }
  });
});
