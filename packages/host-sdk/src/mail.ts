import type { HostPermission } from "@khizana/shared/host";
import type { MiniAppContext } from "./context";

export const RECEIVE_OUTCOMES = ["stored", "unknown_address", "mailbox_full"] as const;
export type ReceiveOutcome = (typeof RECEIVE_OUTCOMES)[number];

export interface InboundMailAttachment {
  readonly filename: string;
  readonly contentType: string;
  readonly size: number;
}

export interface InboundMail {
  /** SHA-256 hex of the raw message bytes (64 characters): the same on every delivery attempt. */
  readonly id: string;
  /** The SMTP envelope sender. */
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly attachments: readonly InboundMailAttachment[];
}

export interface MailReceiveResult {
  readonly outcome: ReceiveOutcome;
}

export interface MailReceiver<R extends HostPermission, P extends HostPermission> {
  /**
   * An exception propagates out of the host's inbound entry, which decides whether it is a
   * temporary failure; the sender may then retry, so this must be idempotent (key by `mail.id`).
   */
  handle(ctx: MiniAppContext<R, P>, mail: InboundMail): Promise<MailReceiveResult>;
}
