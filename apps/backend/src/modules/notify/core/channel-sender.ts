import type { OutboundChannel, SendOutcome, WorkspaceRole } from "@khizana/shared/host";

export interface Recipient {
  readonly userId: string;
  readonly name: string;
  readonly role: WorkspaceRole;
  readonly addresses: Partial<Record<OutboundChannel, string>>;
}

export interface OutboundMessage {
  readonly workspaceId: string;
  readonly notificationId: string;
  readonly appName: string;
  readonly title: string;
  readonly body: string;
  /** A published web page, never an internal path and never supplied by the app. */
  readonly openUrl: string;
  readonly unsubscribeUrl: string;
}

export interface ChannelSender {
  readonly channel: OutboundChannel;
  /** Throws on a transient failure, so the run is retried. */
  send(message: OutboundMessage, recipient: Recipient): Promise<SendOutcome>;
}

export type ChannelSenders = { readonly [C in OutboundChannel]: ChannelSender };
