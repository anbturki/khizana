import type { SMTP_SECURITIES } from "@khizana/settings";
import nodemailer from "nodemailer";
import { EmailRejectedError, EmailSendError } from "../application/email-errors";
import {
  allRecipients,
  assertEmailBody,
  type EmailAddress,
  type EmailPort,
} from "../application/email-port";

export type SmtpSecurity = (typeof SMTP_SECURITIES)[number];

const TIMEOUT_MS = 15_000;
const NO_REPLY = 0;
const PERMANENT_FAILURE = 500;
const ENVELOPE_ERROR = "EENVELOPE";

export interface SmtpEmailConfig {
  readonly host: string;
  readonly port: number;
  /** `starttls` refuses a server that offers no encryption; `none` is for a relay on this machine. */
  readonly security: SmtpSecurity;
  readonly user?: string;
  readonly password?: string;
  readonly fromAddress: string;
  readonly fromName?: string;
}

function errorField(error: unknown, key: string): unknown {
  if (typeof error !== "object" || error === null) return undefined;
  return Object.getOwnPropertyDescriptor(error, key)?.value;
}

// The server's reply can quote the message or the login, so only its code is kept.
function sendError(error: unknown, recipients: readonly string[]): Error {
  const reply = errorField(error, "responseCode");
  const status = typeof reply === "number" ? reply : NO_REPLY;
  const refusedEnvelope = errorField(error, "code") === ENVELOPE_ERROR;
  if (refusedEnvelope && status >= PERMANENT_FAILURE) return new EmailRejectedError(recipients);
  return new EmailSendError(status);
}

function mailbox(address: EmailAddress) {
  return { address: address.address, name: address.name ?? "" };
}

function authOf(config: SmtpEmailConfig) {
  if (config.user === undefined) return undefined;
  return { user: config.user, pass: config.password ?? "" };
}

export function smtpTransportOptions(config: SmtpEmailConfig) {
  return {
    host: config.host,
    port: config.port,
    secure: config.security === "tls",
    requireTLS: config.security === "starttls",
    ignoreTLS: config.security === "none",
    auth: authOf(config),
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  };
}

export function smtpEmailAdapter(config: SmtpEmailConfig): EmailPort {
  const transport = nodemailer.createTransport(smtpTransportOptions(config));
  const defaultSender: EmailAddress = { address: config.fromAddress, name: config.fromName };

  return {
    async send(input) {
      assertEmailBody(input);
      try {
        const info = await transport.sendMail({
          from: mailbox(input.from ?? defaultSender),
          to: input.to,
          cc: input.cc,
          bcc: input.bcc,
          subject: input.subject,
          html: input.html,
          text: input.text,
          replyTo: input.replyTo,
          headers: input.headers,
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        return {
          messageId: info.messageId,
          accepted: [...info.accepted],
          rejected: [...info.rejected],
        };
      } catch (error) {
        throw sendError(error, allRecipients(input));
      }
    },
  };
}
