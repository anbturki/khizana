import type { AuthMethod as ScreenMethod } from "@anbase/auth-ui";
import { AUTH_METHODS, type AuthMethod } from "@khizana/shared/schemas";

const SCREEN_METHODS: Record<AuthMethod, ScreenMethod> = {
  [AUTH_METHODS.google]: "social",
  [AUTH_METHODS.emailOtp]: "emailCode",
  [AUTH_METHODS.magicLink]: "emailLink",
};

/** The sign-in form's own controls for the methods the api has switched on. */
export function screenMethodsFor(methods: readonly AuthMethod[]): ScreenMethod[] {
  return methods.map((method) => SCREEN_METHODS[method]);
}
