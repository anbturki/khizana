import { cn } from "@anbase/ui";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { GYM_TONE } from "./tone";

const CHIP = "inline-flex items-center rounded-full px-3 font-semibold text-[13px]";

export function Chip({ children, tone = GYM_TONE.quiet }: { children: ReactNode; tone?: string }) {
  return <span className={cn(CHIP, "py-1.5", tone)}>{children}</span>;
}

export interface ToggleChipProps {
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

/** A filter or tag that is on or off; on changes tone only. */
export function ToggleChip({ pressed, onClick, children }: ToggleChipProps) {
  return (
    <button
      aria-pressed={pressed}
      className={cn(
        CHIP,
        "min-h-9 px-3",
        FOCUS_RING,
        pressed ? GYM_TONE.soft : "bg-muted text-foreground hover:bg-muted/70",
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

/** A labelled set of toggle chips; the legend is for screen readers only. */
export function ChipGroup({ children, label }: { children: ReactNode; label: string }) {
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-2">
      <legend className="sr-only">{label}</legend>
      {children}
    </fieldset>
  );
}
