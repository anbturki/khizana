export interface EmailAddress {
  address: string;
  name?: string;
}

/** Needs a text body, an HTML body, or both; every adapter throws `MissingEmailBodyError` otherwise. */
export interface SendEmailInput {
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html?: string;
  text?: string;
  /** Overrides the sender the adapter was constructed with, for this send only. */
  from?: EmailAddress;
  replyTo?: string;
  /**
   * Carried verbatim as message headers. The reason this exists rather than a
   * named `listUnsubscribe` field: RFC 8058 one-click unsubscribe needs
   * `List-Unsubscribe` and `List-Unsubscribe-Post` together, and a provider
   * that adds another required pair tomorrow should not need a port change.
   */
  headers?: Record<string, string>;
}

export interface SendEmailResult {
  /**
   * Null whenever the provider did not give one back. Cloudflare returns a
   * `message_id` its own documentation does not admit to, so a caller storing
   * this to correlate later delivery events cannot assume it is always there.
   */
  messageId: string | null;
  accepted: string[];
  rejected: string[];
}

export class MissingEmailBodyError extends Error {
  constructor() {
    super("An email needs a text body, an HTML body, or both");
    this.name = "MissingEmailBodyError";
  }
}

export function assertEmailBody(input: SendEmailInput): void {
  const hasText = (input.text ?? "") !== "";
  const hasHtml = (input.html ?? "") !== "";
  if (!hasText && !hasHtml) throw new MissingEmailBodyError();
}

export function toRecipients(to: SendEmailInput["to"]): string[] {
  return typeof to === "string" ? [to] : to;
}

export function allRecipients(input: SendEmailInput): string[] {
  return [...toRecipients(input.to), ...(input.cc ?? []), ...(input.bcc ?? [])];
}

export interface EmailPort {
  send(input: SendEmailInput): Promise<SendEmailResult>;
}
