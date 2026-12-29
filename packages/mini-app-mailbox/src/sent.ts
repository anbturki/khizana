import { ForbiddenError } from "@anbase/errors";
import { bindOperation, type MiniAppInfrastructure, type MiniAppRecords } from "@khizana/host-sdk";
import { visibleAddress } from "./addresses";
import { type MailSource, recentIn, sinceMsOf, visibleIn } from "./messages";
import {
  type Address,
  addressOf,
  COLLECTIONS,
  MAILBOX_AUDIT_VERBS,
  MAILBOX_KINDS,
  MAILBOX_LIMITS,
  messageKey,
  SENT_BODY_IS_UNTRUSTED,
  type SentMessage,
  type SentSummary,
  sentSchema,
} from "./model";
import { NOTICES, noticeActivity } from "./notices";
import {
  deleteSentMessageSpec,
  getSentMessageSpec,
  listSentMessagesSpec,
  sendMessageSpec,
} from "./spec";
import {
  AFTER_EFFECTS,
  bestEffort,
  type MailboxContext,
  type MailboxOperation,
  newId,
  ownerOnly,
  putRecord,
  recordsOf,
  requiredPort,
  seesEveryAddress,
  settingsOf,
  validationError,
  WORKSPACE,
} from "./store";
import { fitBody } from "./text";

const SENT: MailSource<SentMessage> = { collection: COLLECTIONS.sent, schema: sentSchema };
const NOT_YOUR_ADDRESS = "Mail can be sent only from an address this connection requested.";
const NO_BODY = "Give a text body, an html body, or both.";
const TOO_MANY_RECIPIENTS = `At most ${MAILBOX_LIMITS.recipientsMax} recipients across to, cc and bcc.`;

type SendBody =
  | { readonly text: string; readonly html?: string }
  | { readonly text?: string; readonly html: string };

function bodyOf(input: { readonly text?: string; readonly html?: string }): SendBody {
  if (input.text !== undefined) return { text: input.text, html: input.html };
  if (input.html !== undefined) return { html: input.html };
  throw validationError("text", NO_BODY);
}

/** Only the connection that requested an address sends from it: in the web app too, a member cannot send as an agent. */
async function ownAddress(
  ctx: MailboxContext,
  records: MiniAppRecords,
  addressId: string,
): Promise<Address> {
  const address = await visibleAddress(ctx, records, addressId);
  if (address.ownerActorId !== ctx.actor.id) throw new ForbiddenError(NOT_YOUR_ADDRESS);
  return address;
}

function summaryOf({ text: _text, html: _html, ...summary }: SentMessage): SentSummary {
  return summary;
}

function recipientCount(input: {
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly bcc?: readonly string[];
}): number {
  return input.to.length + (input.cc?.length ?? 0) + (input.bcc?.length ?? 0);
}

export function createSentOperations(infra: MiniAppInfrastructure): MailboxOperation[] {
  const { clock, logger } = infra;

  /** Once the port accepted the mail it is out: keeping the copy, the audit row and the notice are best effort. */
  const sendMessage = bindOperation(sendMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      if (recipientCount(input) > MAILBOX_LIMITS.recipientsMax) {
        throw validationError("to", TOO_MANY_RECIPIENTS);
      }
      const body = bodyOf(input);
      const records = recordsOf(ctx);
      const sender = requiredPort(ctx, "email.send");
      const address = await ownAddress(ctx, records, input.fromAddressId);
      const from = addressOf(address);
      const cc = input.cc ?? [];
      const bcc = input.bcc ?? [];
      const result = await sender.send(
        {
          from: { address: from, name: address.label },
          to: input.to,
          cc: input.cc,
          bcc: input.bcc,
          subject: input.subject,
          replyTo: input.replyTo,
          ...body,
        },
        { perHourLimit: settingsOf(ctx).sendQuotaPerHour },
      );
      const now = clock();
      const sent: SentMessage = fitBody(
        {
          id: messageKey(address.id, now, newId()),
          addressId: address.id,
          from,
          to: input.to,
          cc,
          bcc,
          subject: input.subject,
          sentAt: now.toISOString(),
          ownerActorId: ctx.actor.id,
          messageId: result.messageId?.slice(0, MAILBOX_LIMITS.addressMax) ?? null,
          accepted: result.accepted.length,
          rejected: result.rejected.length,
        },
        { text: input.text ?? "", html: input.html ?? "" },
      );
      const kept = await bestEffort(logger, AFTER_EFFECTS.keepCopy, () =>
        putRecord(records, COLLECTIONS.sent, sent.id, sent),
      );
      const summary = {
        recipients: recipientCount(input),
        accepted: sent.accepted,
        rejected: sent.rejected,
        kept,
      };
      const target = { kind: MAILBOX_KINDS.sentMessage, id: sent.id };
      await bestEffort(logger, AFTER_EFFECTS.audit, () =>
        ctx.audit.record({ verb: MAILBOX_AUDIT_VERBS.sent, target, summary }),
      );
      await bestEffort(logger, AFTER_EFFECTS.notify, () =>
        noticeActivity(ctx, { notice: NOTICES.sent, address, subject: undefined, now }),
      );
      return {
        id: kept ? sent.id : null,
        messageId: result.messageId,
        accepted: [...result.accepted],
        rejected: [...result.rejected],
      };
    },
  });

  const listSentMessages = bindOperation(listSentMessagesSpec, {
    async handle(ctx: MailboxContext, input) {
      const messages = await recentIn(ctx, recordsOf(ctx), SENT, {
        addressId: input.addressId,
        sinceMs: sinceMsOf(input.since),
        limit: input.limit,
      });
      return { messages: messages.map(summaryOf) };
    },
  });

  const getSentMessage = bindOperation(getSentMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      const sent = await visibleIn(ctx, recordsOf(ctx), SENT, input.messageId);
      return {
        message: summaryOf(sent),
        body: { untrusted: SENT_BODY_IS_UNTRUSTED, text: sent.text, html: sent.html },
      };
    },
  });

  const deleteSentMessage = bindOperation(deleteSentMessageSpec, {
    async handle(ctx: MailboxContext, input) {
      const records = recordsOf(ctx);
      const sent = await visibleIn(ctx, records, SENT, input.messageId);
      if (seesEveryAddress(ctx)) ownerOnly(ctx);
      const deleted = await records.delete(WORKSPACE, COLLECTIONS.sent, sent.id);
      await ctx.audit.record({
        verb: MAILBOX_AUDIT_VERBS.deleted,
        target: { kind: MAILBOX_KINDS.sentMessage, id: sent.id },
      });
      return { deleted };
    },
  });

  return [sendMessage, listSentMessages, getSentMessage, deleteSentMessage];
}
