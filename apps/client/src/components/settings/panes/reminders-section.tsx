"use client";

import { Input, Switch } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useCatalog } from "@/features/apps/hooks";
import { useReminders, useSetTimeZone, useUpdateReminder } from "@/features/reminders/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { RowText, SettingsRow } from "../settings-row";

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Reminders the member's apps offer, each with a switch and a time of day; hidden when no app declares one. */
export function RemindersSection() {
  const t = useTranslations("settings.reminders");
  const { workspace } = useWorkspace();
  const reminders = useReminders(workspace.id);
  const update = useUpdateReminder(workspace.id);
  const setZone = useSetTimeZone(workspace.id);
  const catalog = useCatalog();

  if (reminders.data === undefined || reminders.data.data.length === 0) return null;
  const { timeZone, data } = reminders.data;
  const names = new Map((catalog.data?.data ?? []).map((entry) => [entry.app, entry.name]));
  const device = browserTimeZone();

  return (
    <section aria-labelledby="reminders-title" className="flex flex-col pt-8">
      <h3 className="font-medium text-[15px]" id="reminders-title">
        {t("title")}
      </h3>
      <p className="pb-2 text-muted-foreground text-sm">
        {t("timeZone", { zone: timeZone })}{" "}
        {device === timeZone ? null : (
          <button
            className="underline underline-offset-2"
            disabled={setZone.isPending}
            onClick={() => setZone.mutate(device)}
            type="button"
          >
            {t("useDeviceZone", { zone: device })}
          </button>
        )}
      </p>
      {data.map((reminder) => {
        const app = names.get(reminder.app) ?? reminder.app;
        return (
          <SettingsRow
            control={
              <>
                <Input
                  aria-label={t("timeLabel", { reminder: reminder.label })}
                  className="w-28"
                  defaultValue={reminder.timeOfDay}
                  disabled={update.isPending}
                  key={reminder.timeOfDay}
                  onBlur={(event) => {
                    const timeOfDay = event.currentTarget.value;
                    if (timeOfDay === "" || timeOfDay === reminder.timeOfDay) return;
                    update.mutate({ app: reminder.app, key: reminder.key, patch: { timeOfDay } });
                  }}
                  type="time"
                />
                <Switch
                  aria-label={t("toggleLabel", { reminder: reminder.label })}
                  checked={reminder.enabled}
                  disabled={update.isPending}
                  onCheckedChange={(enabled) =>
                    update.mutate({ app: reminder.app, key: reminder.key, patch: { enabled } })
                  }
                />
              </>
            }
            key={`${reminder.app}/${reminder.key}`}
            label={<RowText detail={app} title={reminder.label} />}
          />
        );
      })}
      {update.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {update.error.message}
        </p>
      )}
    </section>
  );
}
