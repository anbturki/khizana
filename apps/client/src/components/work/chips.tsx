import { cn } from "@anbase/ui";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { WORK_TONE } from "./tone";

const CHIP = "inline-flex items-center gap-1 rounded-full px-2.5 font-medium text-xs";

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn(CHIP, "py-1", WORK_TONE.quiet, className)}>{children}</span>;
}

export interface ToggleChipProps {
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

/** One member of a closed set or a list, on or off; on changes tone only. */
export function ToggleChip({ pressed, onClick, children }: ToggleChipProps) {
  return (
    <button
      aria-pressed={pressed}
      className={cn(CHIP, "min-h-8", FOCUS_RING, pressed ? WORK_TONE.soft : WORK_TONE.quiet)}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

export function ChipGroup({ children, label }: { children: ReactNode; label: string }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 font-medium text-muted-foreground text-xs">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

/** Toggles `value` in `selected`, keeping the rest in order. */
export function toggled<T extends string>(selected: readonly T[], value: T): T[] {
  if (selected.includes(value)) return selected.filter((item) => item !== value);
  return [...selected, value];
}
