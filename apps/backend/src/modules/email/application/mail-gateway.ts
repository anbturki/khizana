export interface OutboundMail {
  readonly from: { readonly address: string; readonly name?: string };
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly subject: string;
  readonly text?: string;
  readonly html?: string;
  readonly replyTo?: string;
  readonly headers: Readonly<Record<string, string>>;
}

export const GATEWAY_OUTCOMES = {
  sent: "sent",
  quota: "quota",
  failed: "failed",
  allRejected: "all_rejected",
} as const;

export type GatewayResult =
  | {
      readonly outcome: typeof GATEWAY_OUTCOMES.sent;
      readonly messageId: string | null;
      readonly accepted: readonly string[];
      readonly rejected: readonly string[];
    }
  | { readonly outcome: typeof GATEWAY_OUTCOMES.quota }
  | { readonly outcome: typeof GATEWAY_OUTCOMES.failed; readonly status: number | null }
  | { readonly outcome: typeof GATEWAY_OUTCOMES.allRejected; readonly rejected: number };

export interface MailGateway {
  send(mail: OutboundMail): Promise<GatewayResult>;
}
