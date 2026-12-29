import { EmailSendError } from "../application/email-errors";
import {
  allRecipients,
  assertEmailBody,
  type EmailAddress,
  type EmailPort,
  type SendEmailInput,
  type SendEmailResult,
  toRecipients,
} from "../application/email-port";

export interface MailpitEmailConfig {
  baseUrl: string;
  fromAddress: string;
  fromName?: string;
  tags?: readonly string[];
}

interface MailpitRecipient {
  Email: string;
  Name?: string;
}

interface MailpitSendRequest {
  From: MailpitRecipient;
  To: MailpitRecipient[];
  Cc?: MailpitRecipient[];
  Bcc?: string[];
  Subject: string;
  HTML?: string;
  Text?: string;
  ReplyTo?: MailpitRecipient[];
  Headers?: Record<string, string>;
  Tags?: readonly string[];
}

function recipientOf(address: EmailAddress): MailpitRecipient {
  return { Email: address.address, Name: address.name };
}

function emailOnly(address: string): MailpitRecipient {
  return { Email: address };
}

function replyToOf(replyTo: string | undefined): MailpitRecipient[] | undefined {
  if (replyTo === undefined) return undefined;
  return [emailOnly(replyTo)];
}

async function messageIdOf(response: Response): Promise<string | null> {
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null) return null;
  if (!("ID" in body) || typeof body.ID !== "string") return null;
  return body.ID;
}

export function mailpitEmailAdapter(config: MailpitEmailConfig): EmailPort {
  const endpoint = new URL("/api/v1/send", config.baseUrl);
  const defaultSender: EmailAddress = {
    address: config.fromAddress,
    name: config.fromName,
  };

  return {
    async send(input: SendEmailInput): Promise<SendEmailResult> {
      assertEmailBody(input);
      const body: MailpitSendRequest = {
        From: recipientOf(input.from ?? defaultSender),
        To: toRecipients(input.to).map(emailOnly),
        Cc: input.cc?.map(emailOnly),
        Bcc: input.bcc,
        Subject: input.subject,
        HTML: input.html,
        Text: input.text,
        ReplyTo: replyToOf(input.replyTo),
        Headers: input.headers,
        Tags: config.tags,
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new EmailSendError(response.status);
      return {
        messageId: await messageIdOf(response),
        accepted: allRecipients(input),
        rejected: [],
      };
    },
  };
}
