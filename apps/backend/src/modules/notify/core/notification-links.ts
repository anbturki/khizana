import type { OutboundChannel } from "@khizana/shared/host";

export interface UnsubscribeClaim {
  readonly workspaceId: string;
  readonly userId: string;
  readonly app: string;
  readonly channel: OutboundChannel;
}

export const UNSUBSCRIBE_TOKEN_KINDS = ["signed"] as const;
export type UnsubscribeTokenKind = (typeof UNSUBSCRIBE_TOKEN_KINDS)[number];

export interface UnsubscribeTokens {
  issue(claim: UnsubscribeClaim): string;
  /** Null for a tampered, expired or malformed token. */
  read(token: string): UnsubscribeClaim | null;
}

export interface NotificationLinks {
  /** Where the member reads their notifications. */
  inbox(workspaceId: string): string;
  unsubscribe(token: string): string;
}
