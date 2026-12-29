import {
  type FinishedRunStatus,
  type JobRunTrigger,
  OUTBOUND_CHANNELS,
  type OutboundChannel,
  PLATFORM_APP,
  type PlatformJob,
  type SendOutcome,
} from "@khizana/shared/host";
import { z } from "zod";
import type { NewPlatformRun, PlatformRun, RunOutcome } from "../../jobs/core/use-case-types";
import type { ChannelSenders } from "./channel-sender";
import type { NotificationLinks, UnsubscribeTokens } from "./notification-links";
import type {
  NotificationInbox,
  NotificationRow,
  NotificationSettings,
} from "./notification-store";
import type { NotifyingApps, RecipientDirectory } from "./recipient-directory";
import { channelsFor, reaches } from "./routing";
import type { NotificationDelivery } from "./use-case-types";

export const NOTIFY_DELIVER = "notify.deliver" satisfies PlatformJob;
const HOST_TRIGGER = "host" satisfies JobRunTrigger;
const TRIGGER_SEPARATOR = ":";

/** Stored on the run as its error code: a code only, never a message. */
export const DELIVERY_CODES = {
  invalidInput: "notify.invalid_input",
  notificationMissing: "notify.notification_missing",
  appUnavailable: "notify.app_unavailable",
  notMember: "notify.not_member",
  channelOff: "notify.channel_off",
  noAddress: "notify.no_address",
  rejected: "notify.rejected",
} as const;

const deliveryInput = z.object({
  notificationId: z.string().min(1),
  recipientUserId: z.string().min(1),
  channel: z.enum(OUTBOUND_CHANNELS),
});
type DeliveryInput = z.infer<typeof deliveryInput>;

const RUN_STATUS = {
  succeeded: "succeeded",
  skipped: "skipped",
  failed: "failed",
} as const satisfies Record<FinishedRunStatus, FinishedRunStatus>;

const SUCCEEDED: RunOutcome = { status: RUN_STATUS.succeeded, errorCode: null };

function skipped(code: string): RunOutcome {
  return { status: RUN_STATUS.skipped, errorCode: code };
}

function failed(code: string): RunOutcome {
  return { status: RUN_STATUS.failed, errorCode: code };
}

const SEND_RESULTS = {
  sent: SUCCEEDED,
  no_address: skipped(DELIVERY_CODES.noAddress),
  rejected: failed(DELIVERY_CODES.rejected),
} as const satisfies Record<SendOutcome, RunOutcome>;

/** One run per notification and channel: the channel is part of the trigger id. */
export function deliveryRun(
  row: NotificationRow,
  channel: OutboundChannel,
  dueAt: Date,
): NewPlatformRun {
  const input: DeliveryInput = {
    notificationId: row.id,
    recipientUserId: row.recipientUserId,
    channel,
  };
  return {
    workspaceId: row.workspaceId,
    handlerKind: PLATFORM_APP,
    handler: NOTIFY_DELIVER,
    triggerKind: HOST_TRIGGER,
    triggerId: [row.id, channel].join(TRIGGER_SEPARATOR),
    dueAt,
    input,
  };
}

export interface NotificationDeliveryDeps {
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
  readonly recipients: RecipientDirectory;
  readonly apps: NotifyingApps;
  readonly senders: ChannelSenders;
  readonly tokens: UnsubscribeTokens;
  readonly links: NotificationLinks;
}

/** Re-reads everything at send time: a member who left, lost access or muted the app is skipped. */
export function createNotificationDelivery(deps: NotificationDeliveryDeps): NotificationDelivery {
  const { inbox, settings, recipients, apps, senders, tokens, links } = deps;

  async function deliver(run: PlatformRun): Promise<RunOutcome> {
    const parsed = deliveryInput.safeParse(run.input);
    if (!parsed.success) return failed(DELIVERY_CODES.invalidInput);
    const { notificationId, recipientUserId, channel } = parsed.data;
    const workspaceId = run.workspaceId;

    const notification = await inbox.find(workspaceId, recipientUserId, notificationId);
    if (notification === null) return skipped(DELIVERY_CODES.notificationMissing);
    const app = await apps.find(workspaceId, notification.app);
    if (app === null) return skipped(DELIVERY_CODES.appUnavailable);
    const [recipient] = await recipients.members(workspaceId, { userIds: [recipientUserId] });
    if (recipient === undefined) return skipped(DELIVERY_CODES.notMember);
    if (!reaches(notification.app, app, recipient.role)) {
      return skipped(DELIVERY_CODES.appUnavailable);
    }
    const stored = await settings.forApp(workspaceId, [recipientUserId], notification.app);
    if (!channelsFor(stored, notification.category).has(channel))
      return skipped(DELIVERY_CODES.channelOff);

    const token = tokens.issue({
      workspaceId,
      userId: recipientUserId,
      app: notification.app,
      channel,
    });
    const outcome = await senders[channel].send(
      {
        workspaceId,
        notificationId,
        appName: app.name,
        title: notification.title,
        body: notification.body,
        openUrl: links.inbox(workspaceId),
        unsubscribeUrl: links.unsubscribe(token),
      },
      recipient,
    );
    return SEND_RESULTS[outcome];
  }

  return { deliver };
}
