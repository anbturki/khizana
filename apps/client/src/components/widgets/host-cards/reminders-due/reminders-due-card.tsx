"use client";

import { useFormatter, useTranslations } from "next-intl";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { Reminder } from "@/features/reminders/api";
import { useReminders } from "@/features/reminders/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

const SHOWN_REMINDERS = 3;

type Scheduled = Reminder & { readonly nextFireAt: string };

function isScheduled(reminder: Reminder): reminder is Scheduled {
  return reminder.enabled && reminder.nextFireAt !== null;
}

/** Switched-on reminders, soonest first. */
export function nextReminders(reminders: readonly Reminder[]): Scheduled[] {
  return reminders
    .filter(isScheduled)
    .sort((a, b) => a.nextFireAt.localeCompare(b.nextFireAt))
    .slice(0, SHOWN_REMINDERS);
}

function RemindersBody() {
  const t = useTranslations("home.widgets");
  const states = useTranslations("states");
  const format = useFormatter();
  const { workspace } = useWorkspace();
  const reminders = useReminders(workspace.id);

  if (reminders.isPending) return <LoadingRegion label={states("loading")} />;
  if (reminders.isError) {
    return <ErrorRegion error={reminders.error} onRetry={() => reminders.refetch()} />;
  }
  const next = nextReminders(reminders.data.data);
  if (next.length === 0) return <p className="text-muted-foreground text-sm">{t("noReminders")}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {next.map((reminder) => (
        <li
          className="flex items-center justify-between gap-3 text-sm"
          key={`${reminder.app}/${reminder.key}`}
        >
          <span className="truncate font-medium">{reminder.label}</span>
          <time className="shrink-0 text-muted-foreground" dateTime={reminder.nextFireAt}>
            {format.dateTime(new Date(reminder.nextFireAt), {
              timeZone: reminders.data.timeZone,
              weekday: "short",
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
        </li>
      ))}
    </ul>
  );
}

export function RemindersDueCard() {
  const t = useTranslations("home.widgets");
  return (
    <SurfaceSection className="h-full" title={t("cards.reminders_due")}>
      <RemindersBody />
    </SurfaceSection>
  );
}
