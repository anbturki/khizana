import type { AuthMethod, SignInMethods } from "@khizana/shared/schemas";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";

export const SIGN_IN_METHODS_PATH = "/sign-in-methods";

// better-auth allows three requests in ten seconds to any path that starts with /sign-in. Those
// are attempts; this one only draws the screen, so it gets the usual limit.
const VIEW_LIMIT = { window: 10, max: 100 } as const;

/** Tells the sign-in screen what to offer; a method that is off is never named. */
export function signInMethods(methods: readonly AuthMethod[]) {
  const body: SignInMethods = { methods: [...methods] };
  return {
    id: "sign-in-methods",
    rateLimit: [{ pathMatcher: (path) => path === SIGN_IN_METHODS_PATH, ...VIEW_LIMIT }],
    endpoints: {
      signInMethods: createAuthEndpoint(SIGN_IN_METHODS_PATH, { method: "GET" }, async (ctx) =>
        ctx.json(body),
      ),
    },
  } satisfies BetterAuthPlugin;
}
