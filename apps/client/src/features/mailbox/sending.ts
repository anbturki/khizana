import { MAILBOX_LIMITS, sendMessageSpec } from "@khizana/mini-app-mailbox";
import { OperationError } from "@/lib/operation-fetch";
import type { AddressItem, SendInput } from "./api";

const HTTP_STATUS = { forbidden: 403, unprocessable: 422, tooManyRequests: 429 } as const;
const MS_PER_MINUTE = 60_000;

export const RECIPIENT_FIELDS = ["to", "cc", "bcc"] as const;
export type RecipientField = (typeof RECIPIENT_FIELDS)[number];

/** One recipient input; the key keeps an input's identity while others are added or removed. */
export interface RecipientEntry {
  readonly key: string;
  readonly value: string;
}
export type RecipientDraft = Record<RecipientField, readonly RecipientEntry[]>;

export function newRecipient(): RecipientEntry {
  return { key: crypto.randomUUID(), value: "" };
}

export function emptyRecipients(): RecipientDraft {
  return { to: [newRecipient()], cc: [], bcc: [] };
}

const emailSchema = sendMessageSpec.input.shape.to.element;
const subjectSchema = sendMessageSpec.input.shape.subject;

/** A send goes out only from an address the caller requested: in the web app, the member's own. */
export function sendableAddresses(
  addresses: readonly AddressItem[],
  userId: string,
): AddressItem[] {
  return addresses.filter((address) => address.ownerActorId === userId);
}

export function isEmail(value: string): boolean {
  return emailSchema.safeParse(value.trim()).success;
}

function filled(entries: readonly RecipientEntry[]): string[] {
  return entries.map((entry) => entry.value.trim()).filter((value) => value !== "");
}

export interface ComposeDraft {
  readonly fromAddressId: string | null;
  readonly recipients: RecipientDraft;
  readonly subject: string;
  readonly text: string;
}

/** The send input when every filled entry is valid and there is a sender, a recipient and a subject. */
export function readyToSend(draft: ComposeDraft): SendInput | null {
  if (draft.fromAddressId === null) return null;
  const to = filled(draft.recipients.to);
  const cc = filled(draft.recipients.cc);
  const bcc = filled(draft.recipients.bcc);
  const everyValid = [...to, ...cc, ...bcc].every(isEmail);
  if (to.length === 0 || !everyValid) return null;
  const subject = subjectSchema.safeParse(draft.subject);
  if (!subject.success || draft.text.length > MAILBOX_LIMITS.bodyMax) return null;
  return {
    fromAddressId: draft.fromAddressId,
    to,
    cc,
    bcc,
    subject: subject.data,
    text: draft.text,
  };
}

export const SEND_FAILURES = ["rateLimited", "senderNotAllowed", "noneAccepted", "other"] as const;
export type SendFailureKind = (typeof SEND_FAILURES)[number];
export const SEND_FAILURE = {
  rateLimited: "rateLimited",
  senderNotAllowed: "senderNotAllowed",
  noneAccepted: "noneAccepted",
  other: "other",
} as const satisfies { readonly [Kind in SendFailureKind]: Kind };

export interface SendFailure {
  readonly kind: SendFailureKind;
  readonly message: string;
  /** Whole minutes to wait, when the host said. */
  readonly retryMinutes: number | null;
}

function kindOf(status: number | undefined): SendFailureKind {
  switch (status) {
    case HTTP_STATUS.tooManyRequests:
      return SEND_FAILURE.rateLimited;
    case HTTP_STATUS.forbidden:
      return SEND_FAILURE.senderNotAllowed;
    case HTTP_STATUS.unprocessable:
      return SEND_FAILURE.noneAccepted;
    default:
      return SEND_FAILURE.other;
  }
}

export function readSendFailure(error: Error): SendFailure {
  if (!(error instanceof OperationError)) {
    return { kind: SEND_FAILURE.other, message: error.message, retryMinutes: null };
  }
  const wait = error.retryAfterMs;
  return {
    kind: kindOf(error.status),
    message: error.message,
    retryMinutes: wait === undefined ? null : Math.max(1, Math.ceil(wait / MS_PER_MINUTE)),
  };
}
