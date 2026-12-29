import { cn } from "@anbase/ui";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { TodayEntry } from "@/features/gym/api";
import { SET_LOGGER_ID } from "./set-logger";
import { GYM_SURFACE } from "./tone";
import { useGymLabels } from "./use-gym-labels";

export interface TodayRowProps {
  readonly entry: TodayEntry;
  readonly muscle: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly onSelect: () => void;
}

export function TodayRow({ entry, muscle, expanded, onToggle, onSelect }: TodayRowProps) {
  const t = useTranslations("gym.today");
  const labels = useGymLabels();
  const scheme = entry.target === null ? "" : labels.target(entry.target);
  return (
    <li
      className={cn(
        "flex items-center gap-3.5 px-4 py-3",
        entry.done ? GYM_SURFACE.done : GYM_SURFACE.row,
      )}
    >
      <button
        aria-label={t(entry.done ? "markNotDone" : "markDone", { name: entry.exerciseName })}
        aria-pressed={entry.done}
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          FOCUS_RING,
          entry.done ? "bg-foreground text-background" : "bg-background text-muted-foreground",
        )}
        onClick={onToggle}
        type="button"
      >
        <Check aria-hidden className="size-5" strokeWidth={2.5} />
      </button>
      <button
        aria-controls={expanded ? SET_LOGGER_ID : undefined}
        aria-expanded={expanded}
        className={cn(
          "flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-lg text-start",
          FOCUS_RING,
        )}
        onClick={onSelect}
        type="button"
      >
        <span className="font-semibold">{entry.exerciseName}</span>
        <span className="text-muted-foreground text-sm">
          {t("logged", { count: entry.loggedSets })}
          {scheme === "" ? null : ` · ${scheme}`}
        </span>
      </button>
      <span className="shrink-0 font-semibold text-muted-foreground text-xs">{muscle}</span>
    </li>
  );
}
