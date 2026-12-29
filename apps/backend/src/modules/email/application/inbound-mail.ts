import type { Logger } from "@anbase/logger";
import { type InboundMail, RECEIVE_OUTCOMES, type ReceiveOutcome } from "@khizana/host-sdk";
import { z } from "zod";
import { MailParseError, type MailParser } from "./mail-parser";
import { domainOf } from "./send-rules";

export const MAIL_REJECT_REASON = {
  tooLarge: "too_large",
  unparseable: "unparseable",
  unknownDomain: "unknown_domain",
  mailboxUnavailable: "mailbox_unavailable",
  unknownAddress: "unknown_address",
  mailboxFull: "mailbox_full",
} as const;
export type MailRejectReason = (typeof MAIL_REJECT_REASON)[keyof typeof MAIL_REJECT_REASON];

/** What the sending server is told: the text a Worker passes to `setReject`. */
export const MAIL_REJECT_MESSAGES: Readonly<Record<MailRejectReason, string>> = {
  [MAIL_REJECT_REASON.tooLarge]: "Message too large",
  [MAIL_REJECT_REASON.unparseable]: "Message could not be read",
  [MAIL_REJECT_REASON.unknownDomain]: "Unknown domain",
  [MAIL_REJECT_REASON.mailboxUnavailable]: "Mailbox unavailable",
  [MAIL_REJECT_REASON.unknownAddress]: "Unknown address",
  [MAIL_REJECT_REASON.mailboxFull]: "Mailbox full",
};

export const INBOUND_MAIL_LIMITS = { maxBytes: 5 * 1024 * 1024, maxAttachments: 50 } as const;

export type MailDelivery =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: MailRejectReason };

export const MAIL_ACCEPTED: MailDelivery = { accepted: true };

export function mailRejected(reason: MailRejectReason): MailDelivery {
  return { accepted: false, reason };
}

const DELIVERY_FOR_OUTCOME: Readonly<Record<ReceiveOutcome, MailDelivery>> = {
  stored: MAIL_ACCEPTED,
  unknown_address: mailRejected(MAIL_REJECT_REASON.unknownAddress),
  mailbox_full: mailRejected(MAIL_REJECT_REASON.mailboxFull),
};

const receiveResult = z.object({ outcome: z.enum(RECEIVE_OUTCOMES) });

/** What the app returned, checked at run time: anything else leaves the mailbox unavailable. */
export function deliveryFor(result: unknown): MailDelivery {
  const parsed = receiveResult.safeParse(result);
  if (!parsed.success) return mailRejected(MAIL_REJECT_REASON.mailboxUnavailable);
  return DELIVERY_FOR_OUTCOME[parsed.data.outcome];
}

/** The workspace app that holds a domain, and the member its mail runs as. */
export interface MailRoute {
  readonly workspaceId: string;
  readonly app: string;
  readonly runAs: string;
}

export type MailRouting =
  | { readonly routed: true; readonly route: MailRoute }
  | { readonly routed: false; readonly reason: MailRejectReason };

export interface MailRouteLookup {
  find(domain: string): Promise<MailRouting>;
}

export interface DeliverMailInput {
  readonly route: MailRoute;
  readonly mail: InboundMail;
  readonly requestId: string;
}

export interface MailDeliverer {
  deliverMail(input: DeliverMailInput): Promise<MailDelivery>;
}

/** The message as the Worker's `email()` handler hands it over. */
export interface RawInboundMessage {
  /** The SMTP envelope sender. */
  readonly from: string;
  readonly to: string;
  readonly rawSize: number;
  readonly raw: ReadableStream<Uint8Array> | Uint8Array;
}

export type InboundResult =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: MailRejectReason; readonly message: string };

export interface InboundMailDeps {
  readonly routes: MailRouteLookup;
  readonly parser: MailParser;
  readonly deliverer: MailDeliverer;
  readonly logger: Logger;
  readonly newId: () => string;
}

const HEX_RADIX = 16;
const HEX_BYTE_WIDTH = 2;

/** Null once the stream passes `limit` bytes; it stops reading there. */
async function readAtMost(
  raw: RawInboundMessage["raw"],
  limit: number,
): Promise<Uint8Array | null> {
  if (raw instanceof Uint8Array) return raw.byteLength > limit ? null : raw;
  const reader = raw.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(HEX_RADIX).padStart(HEX_BYTE_WIDTH, "0")).join("");
}

/**
 * One inbound message, run to its end before the Worker answers: accepted, or a permanent
 * rejection for `setReject`. An exception inside the app propagates out of here; the Worker
 * decides whether it is a temporary failure, so the sender may retry and the app must be idempotent.
 */
export async function receiveInboundMail(
  deps: InboundMailDeps,
  message: RawInboundMessage,
): Promise<InboundResult> {
  const domain = domainOf(message.to);
  const reject = (reason: MailRejectReason, size: number): InboundResult => {
    deps.logger.info({ reason, size, domain }, "inbound mail rejected");
    return { accepted: false, reason, message: MAIL_REJECT_MESSAGES[reason] };
  };

  const routing = await deps.routes.find(domain);
  if (!routing.routed) return reject(routing.reason, message.rawSize);
  if (message.rawSize > INBOUND_MAIL_LIMITS.maxBytes) {
    return reject(MAIL_REJECT_REASON.tooLarge, message.rawSize);
  }
  const bytes = await readAtMost(message.raw, INBOUND_MAIL_LIMITS.maxBytes);
  if (bytes === null) return reject(MAIL_REJECT_REASON.tooLarge, message.rawSize);

  let parsed: Awaited<ReturnType<MailParser["parse"]>>;
  try {
    parsed = await deps.parser.parse(bytes);
  } catch (error) {
    if (!(error instanceof MailParseError)) throw error;
    return reject(MAIL_REJECT_REASON.unparseable, bytes.byteLength);
  }

  const mail: InboundMail = {
    id: await sha256Hex(bytes),
    from: message.from,
    to: message.to,
    subject: parsed.subject,
    text: parsed.text,
    html: parsed.html,
    attachments: parsed.attachments.slice(0, INBOUND_MAIL_LIMITS.maxAttachments),
  };
  const delivery = await deps.deliverer.deliverMail({
    route: routing.route,
    mail,
    requestId: deps.newId(),
  });
  if (!delivery.accepted) return reject(delivery.reason, bytes.byteLength);
  return { accepted: true };
}
