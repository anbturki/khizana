import { RateLimitedError } from "@anbase/errors";
import {
  NOTIFY_RECIPIENT_KIND,
  type NotificationCategory,
  type NotifyRecipients,
  type OwnRef,
} from "@khizana/host-sdk";
import { type Address, addressOf } from "./model";
import { type MailboxContext, optionalPort } from "./store";

const NOTICE_WINDOW_MS = 600_000;
const NOTICE_RECIPIENTS: NotifyRecipients = {
  kind: NOTIFY_RECIPIENT_KIND.members,
  minRole: "owner",
};
const NOTICE_CATEGORY = "agent_activity" satisfies NotificationCategory;

export const NOTICES = {
  received: { key: "received", title: "Mail received", action: "received mail at" },
  sent: { key: "sent", title: "Mail sent", action: "sent mail from" },
} as const;
export type Notice = (typeof NOTICES)[keyof typeof NOTICES];

export interface ActivityNotice {
  readonly notice: Notice;
  readonly address: Address;
  readonly subject: OwnRef | undefined;
  readonly now: Date;
}

/** Names the agent and the address only; one per address and kind in each window, as the key stops repeats. */
export async function noticeActivity(ctx: MailboxContext, activity: ActivityNotice): Promise<void> {
  const { key, title, action } = activity.notice;
  const window = Math.floor(activity.now.getTime() / NOTICE_WINDOW_MS);
  try {
    await optionalPort(ctx, "notify.send")?.send({
      to: NOTICE_RECIPIENTS,
      title,
      body: `${activity.address.ownerLabel} ${action} ${addressOf(activity.address)}.`,
      subject: activity.subject,
      key: `${key}:${activity.address.id}:${window}`,
      category: NOTICE_CATEGORY,
    });
  } catch (error) {
    if (!(error instanceof RateLimitedError)) throw error;
  }
}
