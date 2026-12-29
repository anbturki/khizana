"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { useApiMutation, useApiQuery } from "@/lib/query";
import {
  type ChannelSetting,
  type ChannelSettings,
  type NotificationPage,
  notificationsApi,
  type UnsubscribePreview,
} from "./api";
import { unreadBadge } from "./unread-count";

export const notificationKeys = createQueryKeyFactory("notifications");
export const notificationSettingKeys = createQueryKeyFactory("notification-settings");

const UNREAD = "unread";

export function useNotifications(workspaceId: string) {
  return useApiQuery<NotificationPage>({
    queryKey: notificationKeys.detail(workspaceId),
    queryFn: () => notificationsApi.list(workspaceId, { unreadOnly: false }),
  });
}

export function useUnreadNotifications(workspaceId: string) {
  return useApiQuery<NotificationPage>({
    queryKey: [...notificationKeys.detail(workspaceId), UNREAD],
    queryFn: () => notificationsApi.list(workspaceId, { unreadOnly: true }),
  });
}

/** The unread badge text for the nav; null while loading, on error, and when nothing is unread. */
export function useUnreadBadge(workspaceId: string): string | null {
  const unread = useUnreadNotifications(workspaceId);
  if (unread.data === undefined) return null;
  return unreadBadge(unread.data.data.length, unread.data.hasMore);
}

export function useNotificationSettings(workspaceId: string) {
  return useApiQuery<ChannelSettings>({
    queryKey: notificationSettingKeys.detail(workspaceId),
    queryFn: () => notificationsApi.settings(workspaceId),
  });
}

export function useSetNotificationSetting(workspaceId: string) {
  return useApiMutation<ChannelSetting, ChannelSetting>({
    mutationFn: (setting) => notificationsApi.setSetting(workspaceId, setting),
    invalidateKeys: [notificationSettingKeys.detail(workspaceId)],
  });
}

export const unsubscribePreviewKeys = createQueryKeyFactory("unsubscribe-preview");

export function useUnsubscribePreview(token: string | null) {
  return useApiQuery<UnsubscribePreview>({
    queryKey: unsubscribePreviewKeys.detail(token ?? ""),
    queryFn: () => notificationsApi.unsubscribePreview(token ?? ""),
    enabled: token !== null,
    retry: false,
  });
}

export function useUnsubscribe() {
  return useApiMutation<unknown, string>({ mutationFn: notificationsApi.unsubscribe });
}
