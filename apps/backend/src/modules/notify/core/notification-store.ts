import type { KeysetCursor, KeysetPage } from "@anbase/db";
import type { OwnRef } from "@khizana/host-sdk";
import type {
  NotificationCategory,
  NotificationSettingScope,
  NotifyChannel,
} from "@khizana/shared/host";
import type { ChannelSetting, MarkReadTarget } from "./use-case-types";

export const NOTIFICATION_STORE_KINDS = ["postgres"] as const;
export type NotificationStoreKind = (typeof NOTIFICATION_STORE_KINDS)[number];

export interface NewNotification {
  readonly workspaceId: string;
  readonly recipientUserId: string;
  readonly app: string;
  readonly category: NotificationCategory;
  readonly title: string;
  readonly body: string;
  readonly subject: OwnRef | null;
  readonly key: string | null;
  readonly createdAt: Date;
  /** Set for a recipient who turned the in-app channel off: it arrives already read. */
  readonly readAt: Date | null;
}

export interface NotificationRow extends NewNotification {
  readonly id: string;
}

export interface InboxQuery {
  readonly workspaceId: string;
  readonly recipientUserId: string;
  /** Apps the recipient may still open; empty matches nothing. */
  readonly apps: readonly string[];
  readonly unreadOnly: boolean;
  readonly cursor: KeysetCursor<string> | null;
  readonly limit: number;
}

export interface NotificationInbox {
  /** Returns only the rows it added: a recipient who already has the key gets nothing new. */
  insertMany(rows: readonly NewNotification[]): Promise<readonly NotificationRow[]>;
  find(workspaceId: string, recipientUserId: string, id: string): Promise<NotificationRow | null>;
  /** Newest first. */
  list(query: InboxQuery): Promise<KeysetPage<NotificationRow>>;
  /** Counts only rows that were unread. */
  markRead(
    workspaceId: string,
    recipientUserId: string,
    target: MarkReadTarget,
    at: Date,
  ): Promise<number>;
}

export interface StoredSetting {
  readonly userId: string;
  readonly category: NotificationSettingScope;
  readonly channel: NotifyChannel;
  readonly enabled: boolean;
}

/** Stored choices only; a missing one means the channel's default. */
export interface NotificationSettings {
  listFor(workspaceId: string, userId: string): Promise<readonly ChannelSetting[]>;
  forApp(
    workspaceId: string,
    userIds: readonly string[],
    app: string,
  ): Promise<readonly StoredSetting[]>;
  set(workspaceId: string, userId: string, setting: ChannelSetting, at: Date): Promise<void>;
}
