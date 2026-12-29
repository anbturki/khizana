import { apiKeyClient } from "@better-auth/api-key/client";
import { emailOTPClient, magicLinkClient, organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

function webOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.WEB_APP_URL ?? "http://localhost:3960";
}

export const authClient = createAuthClient({
  baseURL: webOrigin(),
  plugins: [emailOTPClient(), magicLinkClient(), organizationClient(), apiKeyClient()],
});
