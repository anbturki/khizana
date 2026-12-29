"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { type Reminder, type ReminderPatch, type Reminders, remindersApi } from "./api";

export const reminderKeys = createQueryKeyFactory("reminders");

export function useReminders(workspaceId: string) {
  return useApiQuery<Reminders>({
    queryKey: reminderKeys.detail(workspaceId),
    queryFn: () => remindersApi.list(workspaceId),
  });
}

interface ReminderChange {
  readonly app: string;
  readonly key: string;
  readonly patch: ReminderPatch;
}

export function useUpdateReminder(workspaceId: string) {
  return useApiMutation<Reminder, ReminderChange>({
    mutationFn: ({ app, key, patch }) => remindersApi.update(workspaceId, app, key, patch),
    invalidateKeys: [reminderKeys.detail(workspaceId)],
  });
}

export function useSetTimeZone(workspaceId: string) {
  return useApiMutation<unknown, string>({
    mutationFn: (timeZone) => remindersApi.setTimeZone(timeZone),
    invalidateKeys: [reminderKeys.detail(workspaceId)],
  });
}
