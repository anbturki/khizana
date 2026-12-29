import { cn } from "@anbase/ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { HistorySet } from "@/features/gym/api";
import { GYM_TONE } from "./tone";
import { useGymLabels } from "./use-gym-labels";

export interface LoggedSetsProps {
  readonly sets: readonly HistorySet[];
  readonly next: number;
  readonly total: number;
  readonly onRemove?: (setId: string) => void;
}

/** Today's logged sets of one exercise, then a placeholder for each set still to do. */
export function LoggedSets({ sets, next, total, onRemove }: LoggedSetsProps) {
  const t = useTranslations("gym.logger");
  const labels = useGymLabels();
  const remaining = Math.max(total - sets.length, 0);
  const upcoming = Array.from({ length: remaining }, (_, index) => sets.length + index + 1);
  return (
    <ol className="flex flex-wrap gap-2">
      {sets.map((set, index) => (
        <li
          className={cn(
            "flex min-w-24 flex-1 items-center justify-between gap-1 rounded-xl py-1.5 pr-1.5 pl-3 font-semibold text-sm",
            index === sets.length - 1 ? GYM_TONE.soft : GYM_TONE.quiet,
          )}
          key={set.id}
        >
          {labels.set(set)}
          {onRemove === undefined ? null : (
            <button
              aria-label={t("removeSet", { number: index + 1 })}
              className="rounded-md p-1 hover:bg-background/60"
              onClick={() => onRemove(set.id)}
              type="button"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </li>
      ))}
      {upcoming.map((number) => (
        <li
          className={cn(
            "min-w-24 flex-1 rounded-xl bg-background px-3 py-2.5 font-semibold text-muted-foreground text-sm",
            number === next && "text-foreground",
          )}
          key={number}
        >
          {t("set", { number })}
        </li>
      ))}
    </ol>
  );
}
