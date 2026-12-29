import { oneClickUnsubscribeHeaders } from "@anbase/email";
import type { OutboundChannel, SendOutcome } from "@khizana/shared/host";
import { EmailRejectedError } from "../../outbound-mail/application/email-errors";
import type { EmailPort, SendEmailInput } from "../../outbound-mail/application/email-port";
import type { ChannelSender, OutboundMessage } from "../core/channel-sender";

const EMAIL = "email" satisfies OutboundChannel;
const OUTCOME = {
  sent: "sent",
  noAddress: "no_address",
  rejected: "rejected",
} as const satisfies Record<string, SendOutcome>;
const HTTPS = "https:";
const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const LINE_BREAK = /\r?\n/g;
const WHITESPACE_RUN = /\s+/g;
const SPACE = " ";

export type RenderedEmail = Omit<SendEmailInput, "to">;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

// RFC 8058 section 3.1 requires an HTTPS target; a local http origin gets the link in the body only.
function unsubscribeHeaders(url: string): Record<string, string> {
  return new URL(url).protocol === HTTPS ? oneClickUnsubscribeHeaders(url) : {};
}

function html(message: OutboundMessage): string {
  const app = escapeHtml(message.appName);
  const body = escapeHtml(message.body).replace(LINE_BREAK, "<br>");
  return [
    `<p style="color:#666;font-size:13px;margin:0 0 8px">${app}</p>`,
    `<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(message.title)}</h1>`,
    `<p style="margin:0 0 16px">${body}</p>`,
    `<p style="margin:0 0 24px"><a href="${escapeHtml(message.openUrl)}">Open Khizana</a></p>`,
    `<p style="color:#666;font-size:12px;margin:0">You get these emails because notifications from ${app} are on. `,
    `<a href="${escapeHtml(message.unsubscribeUrl)}">Stop emails from ${app}</a></p>`,
  ].join("");
}

function text(message: OutboundMessage): string {
  return [
    message.appName,
    "",
    message.title,
    "",
    message.body,
    "",
    `Open Khizana: ${message.openUrl}`,
    "",
    `Stop emails from ${message.appName}: ${message.unsubscribeUrl}`,
  ].join("\n");
}

export function renderNotificationEmail(message: OutboundMessage): RenderedEmail {
  return {
    // A header line: a line break in an app's title must not start another header.
    subject: message.title.replace(WHITESPACE_RUN, SPACE),
    html: html(message),
    text: text(message),
    headers: unsubscribeHeaders(message.unsubscribeUrl),
  };
}

/** The email channel over the outbound mail port; a bounced address is final, anything else is retried. */
export function createEmailSender(email: EmailPort): ChannelSender {
  return {
    channel: EMAIL,
    async send(message, recipient) {
      const to = recipient.addresses.email;
      if (to === undefined) return OUTCOME.noAddress;
      try {
        await email.send({ to, ...renderNotificationEmail(message) });
        return OUTCOME.sent;
      } catch (error) {
        if (error instanceof EmailRejectedError) return OUTCOME.rejected;
        throw error;
      }
    },
  };
}
