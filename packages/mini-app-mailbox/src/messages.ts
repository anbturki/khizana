import { ConflictError, UnprocessableError } from "@anbase/errors";
import {
  APP_RECORD_ERROR_CODES,
  bindOperation,
  type InboundMail,
  type MiniAppRecords,
  type OwnRef,
  RECEIVE_OUTCOMES,
  type ReceiveOutcome,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { freeSlot, visibleAddress, visibleAddresses } from "./addresses";
import {
  type Address,
  type Attachment,
  addressSchema,
  BODY_IS_UNTRUSTED,
  type Claim,
  COLLECTIONS,
  claimSchema,
  ID_LENGTH,
  MAILBOX_AUDIT_VERBS,
  MAILBOX_EVENTS,
  MAILBOX_KINDS,
  MAILBOX_LIMITS,
  type Message,
  type MessageSummary,
  messageKey,
  messageSchema,
  messageTimestamp,
  parseRecipient,
  receiptSchema,
  UNTRUSTED_NOTICE,
} from "./model";
import { NOTICES, noticeActivity } from "./notices";
import {
  deleteMessageSpec,
  extractSpec,
  getMessageSpec,
  listMessagesSpec,
  waitForMessageSpec,
} from "./spec";
import {
  AFTER_EFFECTS,
  bestEffort,
  createRecord,
  digestId,
  type MailboxContext,
  type MailboxLogger,
  type MailboxOperation,
  optionalPort,
  ownerOnly,
  PAGE_SIZE,
  putRecord,
  readAs,
  recordsOf,
  requireOne,
  scanPrefix,
  seesEveryAddress,
  updateRecord,
  WORKSPACE,
} from "./store";
import { dropBlocks, extractionLinks, fitBody, readableText } from "./text";

const [STORED, UNKNOWN_ADDRESS, MAILBOX_FULL] = RECEIVE_OUTCOMES;

const POLL_MS = 1000;
const MS_PER_DAY = 86_400_000;
const RECEIPT_TTL_MS = MS_PER_DAY;
const CODE = /(?<!#)\b\d{6,8}\b/g;

export interface MailSource<T extends { readonly id: string }> {
  readonly collection: string;
  readonly schema: z.ZodType<T>;
}

const RECEIVED: MailSource<Message> = { collection: COLLECTIONS.messages, schema: messageSchema };

function summaryOf(message: Message): MessageSummary {
  return {
    id: message.id,
    addressId: message.addressId,
    from: message.from,
    to: message.to,
    subject: message.subject,
    receivedAt: message.receivedAt,
    attachmentCount: message.attachments.length,
  };
}

function clampAttachment(attachment: Attachment): Attachment {
  const size = Number.isFinite(attachment.size) ? Math.trunc(attachment.size) : 0;
  return {
    filename: attachment.filename.slice(0, MAILBOX_LIMITS.nameMax),
    contentType: attachment.contentType.slice(0, MAILBOX_LIMITS.nameMax),
    size: Math.min(Math.max(size, 0), Number.MAX_SAFE_INTEGER),
  };
}

async function addressFor(records: MiniAppRecords, to: string): Promise<Address | null> {
  const recipient = parseRecipient(to);
  if (recipient === null) return null;
  const claimId = await digestId(`${recipient.domain}:${recipient.tag}`);
  const claim = await records.get(WORKSPACE, COLLECTIONS.addressClaims, claimId);
  const parsed = claim === null ? null : readAs(claimSchema, claim.data);
  if (parsed === null || parsed.addressId === null) return null;
  const address = await records.get(WORKSPACE, COLLECTIONS.addresses, parsed.addressId);
  return address === null ? null : readAs(addressSchema, address.data);
}

export function isQuotaError(error: unknown): boolean {
  return error instanceof UnprocessableError && error.code === APP_RECORD_ERROR_CODES.quotaExceeded;
}

function auditReceived(ctx: MailboxContext, outcome: ReceiveOutcome, target: OwnRef) {
  return ctx.audit.record({ verb: MAILBOX_AUDIT_VERBS.received, target, summary: { outcome } });
}

interface Delivery {
  readonly messageId: string;
  readonly receivedAt: Date;
  readonly duplicate: boolean;
}

/**
 * The receipt is written create-only before the message, keyed by the address and the host's
 * message id, so a retried delivery finds it and stores nothing twice. A receipt whose message is
 * missing (a crash between the two writes) is completed, never skipped.
 */
async function claimDelivery(
  records: MiniAppRecords,
  receiptId: string,
  fresh: Omit<Delivery, "duplicate">,
): Promise<Delivery> {
  const found = await records.get(WORKSPACE, COLLECTIONS.receipts, receiptId);
  const receipt = found === null ? null : readAs(receiptSchema, found.data);
  if (receipt !== null) {
    const stored = await records.get(WORKSPACE, COLLECTIONS.messages, receipt.messageId);
    const receivedAt = new Date(receipt.receivedAt);
    return { messageId: receipt.messageId, receivedAt, duplicate: stored !== null };
  }
  const data = { messageId: fresh.messageId, receivedAt: fresh.receivedAt.toISOString() };
  if (found !== null) {
    await putRecord(records, COLLECTIONS.receipts, receiptId, data);
    return { ...fresh, duplicate: false };
  }
  try {
    await createRecord(records, COLLECTIONS.receipts, receiptId, data);
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    return claimDelivery(records, receiptId, fresh);
  }
  return { ...fresh, duplicate: false };
}

async function claimOrFull(
  records: MiniAppRecords,
  receiptId: string,
  fresh: Omit<Delivery, "duplicate">,
): Promise<Delivery | null> {
  try {
    return await claimDelivery(records, receiptId, fresh);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    return null;
  }
}

/**
 * Idempotent, because the host retries on a thrown error: once the message is stored, the event,
 * the audit row and the notice are best effort. Mail to an unknown address is not audited: anyone
 * can send it, so it would flood the log.
 */
export async function receiveMessage(
  ctx: MailboxContext,
  mail: InboundMail,
  now: Date,
  logger: MailboxLogger,
): Promise<{ outcome: ReceiveOutcome; messageId: string | null }> {
  const records = recordsOf(ctx);
  const address = await addressFor(records, mail.to);
  if (address === null) return { outcome: UNKNOWN_ADDRESS, messageId: null };
  const receiptId = await digestId(`${address.id}:${mail.id}`);
  const full = async () => {
    const target = { kind: MAILBOX_KINDS.address, id: address.id };
    await bestEffort(logger, AFTER_EFFECTS.audit, () => auditReceived(ctx, MAILBOX_FULL, target));
    return { outcome: MAILBOX_FULL, messageId: null };
  };
  const nonce = receiptId.slice(0, ID_LENGTH);
  const fresh = { messageId: messageKey(address.id, now, nonce), receivedAt: now };
  const delivery = await claimOrFull(records, receiptId, fresh);
  if (delivery === null) return full();
  if (delivery.duplicate) return { outcome: STORED, messageId: delivery.messageId };
  const message: Message = fitBody(
    {
      id: delivery.messageId,
      addressId: address.id,
      from: mail.from.slice(0, MAILBOX_LIMITS.addressMax),
      to: mail.to.slice(0, MAILBOX_LIMITS.addressMax),
      subject: mail.subject.slice(0, MAILBOX_LIMITS.subjectMax),
      receivedAt: delivery.receivedAt.toISOString(),
      attachments: mail.attachments.slice(0, MAILBOX_LIMITS.attachmentsMax).map(clampAttachment),
    },
    { text: mail.text, html: mail.html },
  );
  try {
    await putRecord(records, COLLECTIONS.messages, message.id, message);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    await records.delete(WORKSPACE, COLLECTIONS.receipts, receiptId);
    return full();
  }
  const subject = { kind: MAILBOX_KINDS.message, id: message.id };
  await bestEffort(logger, AFTER_EFFECTS.publish, async () =>
    optionalPort(ctx, "events.publish")?.publish({
      name: MAILBOX_EVENTS.messageReceived,
      subject,
      data: { addressId: address.id },
    }),
  );
  await bestEffort(logger, AFTER_EFFECTS.audit, () => auditReceived(ctx, STORED, subject));
  await bestEffort(logger, AFTER_EFFECTS.notify, () =>
    noticeActivity(ctx, { notice: NOTICES.received, address, subject, now }),
  );
  return { outcome: STORED, messageId: message.id };
}

/** Receipts only need to outlive the host's retries, so they go well before the mail they guard. */
export async function purgeReceipts(records: MiniAppRecords, now: Date): Promise<number> {
  const cutoff = now.getTime() - RECEIPT_TTL_MS;
  const stale: string[] = [];
  let after: string | undefined;
  do {
    const page = await records.list(WORKSPACE, COLLECTIONS.receipts, { limit: PAGE_SIZE, after });
    for (const record of page.records) {
      const receipt = readAs(receiptSchema, record.data);
      if (receipt === null || Date.parse(receipt.receivedAt) < cutoff) stale.push(record.id);
    }
    after = page.next ?? undefined;
  } while (after !== undefined);
  for (const id of stale) await records.delete(WORKSPACE, COLLECTIONS.receipts, id);
  return stale.length;
}

/** Age comes from the time in the record id, so a row that no longer parses is still purged. */
export async function purgeExpiredIn(
  records: MiniAppRecords,
  collection: string,
  retentionDays: number,
  now: Date,
): Promise<number> {
  const cutoff = now.getTime() - retentionDays * MS_PER_DAY;
  let purged = 0;
  let after: string | undefined;
  do {
    const page = await records.list(WORKSPACE, collection, { limit: PAGE_SIZE, after });
    for (const { id } of page.records) {
      const timestamp = messageTimestamp(id);
      if (timestamp !== null && timestamp >= cutoff) continue;
      await records.delete(WORKSPACE, collection, id);
      purged += 1;
    }
    after = page.next ?? undefined;
  } while (after !== undefined);
  return purged;
}

export function purgeExpiredMessages(
  records: MiniAppRecords,
  retentionDays: number,
  now: Date,
): Promise<number> {
  return purgeExpiredIn(records, COLLECTIONS.messages, retentionDays, now);
}

/** Deletes the claim only if it is still the same expired tombstone when written, so a tag taken back meanwhile is never lost. */
async function expireTombstone(
  records: MiniAppRecords,
  id: string,
  cutoff: number,
): Promise<Claim | null> {
  const outcome: { expired: Claim | null } = { expired: null };
  const target = { collection: COLLECTIONS.addressClaims, id, schema: claimSchema };
  await updateRecord(records, target, (current, stored) => {
    outcome.expired = null;
    if (stored === null) return null;
    const isExpired =
      current !== null &&
      current.addressId === null &&
      current.releasedAt !== null &&
      Date.parse(current.releasedAt) < cutoff;
    if (!isExpired) return stored.data;
    outcome.expired = current;
    return null;
  });
  return outcome.expired;
}

/** A released tag is reserved for the retention period, the time its old mail is kept, then it is free again. */
export async function purgeReleasedTags(
  records: MiniAppRecords,
  retentionDays: number,
  now: Date,
): Promise<number> {
  const cutoff = now.getTime() - retentionDays * MS_PER_DAY;
  let purged = 0;
  let after: string | undefined;
  do {
    const page = await records.list(WORKSPACE, COLLECTIONS.addressClaims, {
      limit: PAGE_SIZE,
      after,
    });
    for (const record of page.records) {
      const expired = await expireTombstone(records, record.id, cutoff);
      if (expired === null) continue;
      await freeSlot(records, expired.ownerActorId);
      purged += 1;
    }
    after = page.next ?? undefined;
  } while (after !== undefined);
  return purged;
}

export interface RecentQuery {
  readonly addressId: string | undefined;
  readonly sinceMs: number | null;
  readonly limit: number;
}

/** An address's mail sits newest first in id order, so the scan stops at the limit or at `since`. */
async function recentOf<T extends { readonly id: string }>(
  records: MiniAppRecords,
  source: MailSource<T>,
  addressId: string,
  query: RecentQuery,
): Promise<T[]> {
  const found: T[] = [];
  await scanPrefix(records, source.collection, `${addressId}.`, (record) => {
    const timestamp = messageTimestamp(record.id);
    if (timestamp === null) return true;
    if (query.sinceMs !== null && timestamp <= query.sinceMs) return false;
    const item = readAs(source.schema, record.data);
    if (item !== null) found.push(item);
    return found.length < query.limit;
  });
  return found;
}

function newestFirst(a: { readonly id: string }, b: { readonly id: string }): number {
  const age = (messageTimestamp(b.id) ?? 0) - (messageTimestamp(a.id) ?? 0);
  return age || b.id.localeCompare(a.id);
}

export async function recentIn<T extends { readonly id: string }>(
  ctx: MailboxContext,
  records: MiniAppRecords,
  source: MailSource<T>,
  query: RecentQuery,
): Promise<T[]> {
  const addresses =
    query.addressId === undefined
      ? await visibleAddresses(ctx, records)
      : [await visibleAddress(ctx, records, query.addressId)];
  const found: T[] = [];
  for (const address of addresses) {
    found.push(...(await recentOf(records, source, address.id, query)));
  }
  return found.sort(newestFirst).slice(0, query.limit);
}

export function sinceMsOf(since: string | undefined): number | null {
  return since === undefined ? null : Date.parse(since);
}

export async function visibleIn<T extends { readonly id: string }>(
  ctx: MailboxContext,
  records: MiniAppRecords,
  source: MailSource<T>,
  id: string,
): Promise<T> {
  const [addressId = ""] = id.split(".");
  await visibleAddress(ctx, records, addressId);
  return requireOne(records, source.collection, id, source.schema);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractFrom(message: Pick<Message, "text" | "html">) {
  const text = message.text.slice(0, MAILBOX_LIMITS.extractScanMax);
  const html = dropBlocks(message.html.slice(0, MAILBOX_LIMITS.extractScanMax));
  const readable = text === "" ? readableText(html) : text;
  const codes = [...new Set(readable.match(CODE) ?? [])].slice(0, MAILBOX_LIMITS.extractedMax);
  return { codes, links: extractionLinks(text, html) };
}

export function createMessageOperations(): MailboxOperation[] {
  const listMessages = bindOperation(listMessagesSpec, {
    async handle(ctx: MailboxContext, input) {
      const messages = await recentIn(ctx, recordsOf(ctx), RECEIVED, {
        addressId: input.addressId,
        sinceMs: sinceMsOf(input.since),
        limit: input.limit,
      });
      return { messages: messages.map(summaryOf) };
    },
  });

  const waitForMessage = bindOperation(waitForMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const query = {
        addressId: input.addressId,
        sinceMs: sinceMsOf(input.since),
        limit: MAILBOX_LIMITS.waitMessagesMax,
      };
      const polls = Math.floor((input.timeoutSeconds * 1000) / POLL_MS);
      for (let poll = 0; poll <= polls; poll += 1) {
        const fresh = await recentIn(ctx, records, RECEIVED, query);
        if (fresh.length > 0) return { messages: fresh.map(summaryOf), timedOut: false };
        if (poll < polls) await sleep(POLL_MS);
      }
      return { messages: [], timedOut: true };
    },
  });

  const getMessage = bindOperation(getMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      const { text, html, ...rest } = await visibleIn(
        ctx,
        recordsOf(ctx),
        RECEIVED,
        input.messageId,
      );
      return {
        message: rest,
        body: { untrusted: BODY_IS_UNTRUSTED, notice: UNTRUSTED_NOTICE, text, html },
      };
    },
  });

  const extract = bindOperation(extractSpec, {
    async handle(ctx: MailboxContext, input) {
      return extractFrom(await visibleIn(ctx, recordsOf(ctx), RECEIVED, input.messageId));
    },
  });

  const deleteMessage = bindOperation(deleteMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const message = await visibleIn(ctx, records, RECEIVED, input.messageId);
      if (seesEveryAddress(ctx)) ownerOnly(ctx);
      const deleted = await records.delete(WORKSPACE, COLLECTIONS.messages, message.id);
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.deleted,
        target: { kind: MAILBOX_KINDS.message, id: message.id },
      });
      return { deleted };
    },
  });

  return [listMessages, waitForMessage, getMessage, extract, deleteMessage];
}
