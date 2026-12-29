import { NOTIFICATION_SETTING_SCOPES, NOTIFY_CHANNELS } from "@khizana/shared/host";
import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";
import { hostApi } from "@/lib/host-api";
import { listEnvelope } from "@/lib/list-envelope";

// HOST_LIMITS.notificationsMaxPageSize: the largest page the api returns.
export const NOTIFICATIONS_PAGE_SIZE = 100;

const notificationSchema = z.object({
  id: z.string(),
  app: z.string(),
  title: z.string(),
  body: z.string(),
  createdAt: z.string(),
  readAt: z.string().nullable(),
});

const notificationPageSchema = listEnvelope(notificationSchema);

export type Notification = z.output<typeof notificationSchema>;
export type NotificationPage = z.output<typeof notificationPageSchema>;

const channelSettingSchema = z.object({
  app: z.string(),
  category: z.enum(NOTIFICATION_SETTING_SCOPES),
  channel: z.enum(NOTIFY_CHANNELS),
  enabled: z.boolean(),
});
const channelSettingsSchema = z.object({ data: z.array(channelSettingSchema) });

export type ChannelSetting = z.output<typeof channelSettingSchema>;

const UNSUBSCRIBE_PREVIEW_PATH = "/api/notifications/unsubscribe/preview";
const unsubscribePreviewSchema = z.object({ channel: z.enum(NOTIFY_CHANNELS) });
export type UnsubscribePreview = z.output<typeof unsubscribePreviewSchema>;
export type ChannelSettings = z.output<typeof channelSettingsSchema>;

function settingsPath(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/notification_settings`;
}

export interface NotificationQuery {
  readonly unreadOnly: boolean;
}

export const notificationsApi = {
  list: (workspaceId: string, { unreadOnly }: NotificationQuery) =>
    contractRequest(
      notificationPageSchema,
      `/api/workspaces/${encodeURIComponent(workspaceId)}/notifications`,
      { query: { unread: String(unreadOnly), limit: NOTIFICATIONS_PAGE_SIZE } },
    ),

  settings: (workspaceId: string) =>
    contractRequest(channelSettingsSchema, settingsPath(workspaceId)),

  setSetting: (workspaceId: string, setting: ChannelSetting) =>
    contractRequest(channelSettingSchema, settingsPath(workspaceId), {
      method: "PUT",
      body: setting,
    }),

  /** What a link would turn off, read without acting on it. */
  unsubscribePreview: (token: string) =>
    contractRequest(unsubscribePreviewSchema, UNSUBSCRIBE_PREVIEW_PATH, { query: { token } }),

  unsubscribe: (token: string) =>
    hostApi.api.notifications.unsubscribe.post({}, { query: { token } }),
};
