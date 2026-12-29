"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { type IssuedTelegramCode, type TelegramLink, telegramLinkApi } from "./api";

export const telegramLinkKeys = createQueryKeyFactory("telegram-link");
const STATUS_KEY = telegramLinkKeys.detail("me");

/** Checks every `pollMs` until the link exists, so a page waiting on the bot updates by itself. */
export function useTelegramLink(pollMs: number | false = false) {
  return useApiQuery<TelegramLink>({
    queryKey: STATUS_KEY,
    queryFn: telegramLinkApi.status,
    refetchInterval: (query) => {
      if (query.state.data?.status === TELEGRAM_LINK_STATUSES.linked) return false;
      return pollMs;
    },
  });
}

export function useIssueTelegramCode() {
  return useApiMutation<IssuedTelegramCode>({ mutationFn: telegramLinkApi.issueCode });
}

export function useUnlinkTelegram() {
  return useApiMutation<unknown>({
    mutationFn: telegramLinkApi.unlink,
    invalidateKeys: [STATUS_KEY],
  });
}
