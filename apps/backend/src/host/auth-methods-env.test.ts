import { describe, expect, test } from "bun:test";
import { ConfigError } from "@anbase/env";
import { AUTH_ENV_KEYS } from "@khizana/shared/host";
import { AUTH_METHODS } from "@khizana/shared/schemas";
import { loadAuthMethodsEnv } from "./auth-methods-env";

const GOOGLE = {
  [AUTH_ENV_KEYS.googleClientId]: "client-id",
  [AUTH_ENV_KEYS.googleClientSecret]: "client-secret",
};
function failureOf(env: Record<string, string>): string {
  try {
    loadAuthMethodsEnv(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.message;
    throw error;
  }
  throw new Error("Expected a ConfigError.");
}

describe("the sign-in methods setting", () => {
  test("unset keeps today's methods: Google once its client is set", () => {
    expect(loadAuthMethodsEnv(GOOGLE)).toEqual({
      methods: [AUTH_METHODS.google, AUTH_METHODS.emailOtp, AUTH_METHODS.magicLink],
      google: { clientId: "client-id", clientSecret: "client-secret" },
    });
    expect(loadAuthMethodsEnv({ [AUTH_ENV_KEYS.methods]: "" })).toEqual({
      methods: [AUTH_METHODS.emailOtp, AUTH_METHODS.magicLink],
      google: null,
    });
  });

  test("google listed without its client fails startup", () => {
    expect(failureOf({ [AUTH_ENV_KEYS.methods]: "google" })).toContain(
      AUTH_ENV_KEYS.googleClientId,
    );
  });

  test.each([
    [AUTH_ENV_KEYS.methods, "email_otp,password"],
    [AUTH_ENV_KEYS.methods, ","],
  ])("%s=%s fails startup without echoing the value", (key, value) => {
    const message = failureOf({ [key]: value });
    expect(message).toContain(key);
    expect(message).not.toContain(value);
  });
});
