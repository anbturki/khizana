"use client";

import { cn } from "@anbase/ui";
import { CLOSED_STATUS_CATEGORIES, type Priority, type StatusCategory } from "@khizana/shared/work";
import {
  CircleAlert,
  type LucideIcon,
  Minus,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { dateOf, localToday } from "@/features/work/calendar";
import { CATEGORY_DOT, PRIORITY_TONE } from "@/features/work/closed-sets";

const PRIORITY_ICON: Record<Priority, LucideIcon> = {
  none: Minus,
  low: SignalLow,
  medium: SignalMedium,
  high: SignalHigh,
  urgent: CircleAlert,
};

export function StatusDot({ category, label }: { category: StatusCategory; label?: string }) {
  const className = cn("inline-block size-2.5 shrink-0 rounded-full", CATEGORY_DOT[category]);
  if (label === undefined) return <span aria-hidden className={className} />;
  return <span aria-label={label} className={className} role="img" />;
}

export function PriorityMark({ priority }: { priority: Priority }) {
  const t = useTranslations("work.priority");
  const Icon = PRIORITY_ICON[priority];
  return (
    <span
      className={cn("relative inline-flex shrink-0", PRIORITY_TONE[priority])}
      title={t(priority)}
    >
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{t(priority)}</span>
    </span>
  );
}

function isClosed(category: StatusCategory): boolean {
  return CLOSED_STATUS_CATEGORIES.some((closed) => closed === category);
}

/** A short due date; an open task past it reads in the warning tone. */
export function DueDate({ due, category }: { due: string | null; category: StatusCategory }) {
  const format = useFormatter();
  if (due === null) return null;
  const overdue = !isClosed(category) && due < localToday();
  return (
    <time
      className={cn(
        "shrink-0 text-xs tabular-nums",
        overdue ? "text-destructive" : "text-muted-foreground",
      )}
      dateTime={due}
    >
      {format.dateTime(dateOf(due), {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })}
    </time>
  );
}
