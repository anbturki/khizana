import { signPayload, verifyPayload } from "@anbase/auth";
import { OUTBOUND_CHANNELS } from "@khizana/shared/host";
import { z } from "zod";
import type { UnsubscribeClaim, UnsubscribeTokens } from "../core/notification-links";

// Long enough to outlive an email left unread for a while; a stale link only means the member
// turns email off from their settings instead.
export const UNSUBSCRIBE_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1_000;

const claimSchema = z
  .object({
    workspaceId: z.string().min(1),
    userId: z.string().min(1),
    app: z.string().min(1),
    channel: z.enum(OUTBOUND_CHANNELS),
  })
  .strict();

export interface SignedUnsubscribeTokensOptions {
  /** The `NOTIFY_UNSUBSCRIBE_KEY` secret. */
  readonly secret: string;
  readonly ttlMs?: number;
}

/** HMAC-signed with an expiry (`@anbase/auth` signed state), so the link needs no session. */
export function createSignedUnsubscribeTokens(
  options: SignedUnsubscribeTokensOptions,
): UnsubscribeTokens {
  const ttlMs = options.ttlMs ?? UNSUBSCRIBE_TOKEN_TTL_MS;
  return {
    issue(claim) {
      return signPayload<UnsubscribeClaim>(options.secret, claim, ttlMs);
    },
    read(token) {
      const payload = verifyPayload<unknown>(options.secret, token);
      const parsed = claimSchema.safeParse(payload);
      return parsed.success ? parsed.data : null;
    },
  };
}
