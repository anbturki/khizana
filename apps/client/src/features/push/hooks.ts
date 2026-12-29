"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { useApiMutation, useApiQuery } from "@/lib/query";
import {
  type PushConfig,
  type PushSubscriptionItem,
  type PushSubscriptionPage,
  pushApi,
  type SubscribeInput,
} from "./api";

export const pushConfigKeys = createQueryKeyFactory("push-config");
export const pushSubscriptionKeys = createQueryKeyFactory("push-subscriptions");

export function usePushConfig(workspaceId: string) {
  return useApiQuery<PushConfig>({
    queryKey: pushConfigKeys.detail(workspaceId),
    queryFn: () => pushApi.config(workspaceId),
  });
}

export function usePushSubscriptions(workspaceId: string) {
  return useApiQuery<PushSubscriptionPage>({
    queryKey: pushSubscriptionKeys.detail(workspaceId),
    queryFn: () => pushApi.list(workspaceId),
  });
}

export function useSubscribePush(workspaceId: string) {
  return useApiMutation<PushSubscriptionItem, SubscribeInput>({
    mutationFn: (input) => pushApi.subscribe(workspaceId, input),
    invalidateKeys: [pushSubscriptionKeys.detail(workspaceId)],
  });
}

export function useRevokePush(workspaceId: string) {
  return useApiMutation<null, string>({
    mutationFn: (subscriptionId) => pushApi.revoke(workspaceId, subscriptionId),
    invalidateKeys: [pushSubscriptionKeys.detail(workspaceId)],
  });
}

/** Push is on for this workspace and the member has at least one device subscribed. */
export function usePushReady(workspaceId: string): boolean {
  const config = usePushConfig(workspaceId);
  const subscriptions = usePushSubscriptions(workspaceId);
  const enabled = config.data?.enabled === true;
  return enabled && (subscriptions.data?.data.length ?? 0) > 0;
}
