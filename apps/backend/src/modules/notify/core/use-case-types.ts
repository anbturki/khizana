import type { KeysetPage } from "@anbase/db";
import type { NotifyInput, ResolvedRef } from "@khizana/host-sdk";
import type {
  NotificationSettingScope,
  NotifyChannel,
  OutboundChannel,
} from "@khizana/shared/host";
import type { PlatformJobHandler } from "../../jobs/core/use-case-types";
import type { CallContext } from "../../shared/call-context";

export interface NotificationView {
  readonly id: string;
  readonly app: string;
  readonly title: string;
  readonly body: string;
  /** Resolved live for the caller; its card is null when they may not see it. */
  readonly subject: ResolvedRef | null;
  readonly createdAt: Date;
  readonly readAt: Date | null;
}

export interface NotificationListQuery {
  readonly unreadOnly: boolean;
  readonly cursor?: string;
  readonly limit?: number;
}

export type MarkReadTarget = { readonly ids: readonly string[] } | { readonly before: Date };

export interface ChannelSetting {
  readonly app: string;
  /** One category, or "all" for every category of the app. */
  readonly category: NotificationSettingScope;
  readonly channel: NotifyChannel;
  readonly enabled: boolean;
}

export interface UnsubscribeInput {
  readonly token: string;
  readonly requestId: string;
}

/** What an unsubscribe link turns off, for the page that asks before it does. */
export interface UnsubscribePreview {
  readonly app: string;
  readonly channel: OutboundChannel;
}

export interface NotifyUseCases {
  /** A recipient who is not a member or may not open the app is dropped, not counted. */
  sendNotification(
    ctx: CallContext,
    app: string,
    input: NotifyInput,
  ): Promise<{ readonly notified: number }>;
  /** The caller's own notifications, newest first. */
  listNotifications(
    ctx: CallContext,
    query: NotificationListQuery,
  ): Promise<KeysetPage<NotificationView>>;
  markRead(ctx: CallContext, target: MarkReadTarget): Promise<{ readonly updated: number }>;
  /** Every app the caller may open, on every channel: the stored choice or its default. */
  listSettings(ctx: CallContext): Promise<readonly ChannelSetting[]>;
  setSetting(ctx: CallContext, setting: ChannelSetting): Promise<ChannelSetting>;
  /** Authorized by the signed token alone; a tampered or expired token is not found. */
  unsubscribe(input: UnsubscribeInput): Promise<void>;
  /** Reads the signed token only and changes nothing; a tampered or expired token is not found. */
  previewUnsubscribe(token: string): Promise<UnsubscribePreview>;
}

export interface NotificationDelivery {
  deliver: PlatformJobHandler;
}
