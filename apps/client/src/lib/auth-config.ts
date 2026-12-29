import { resolveAuthConfig } from "@anbase/auth-ui";
import { isSafeRedirectTarget } from "@anbase/next";

export const authConfig = resolveAuthConfig({
  redirect: { isSafe: isSafeRedirectTarget },
});
