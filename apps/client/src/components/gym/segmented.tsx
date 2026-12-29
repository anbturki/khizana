import { cn } from "@anbase/ui";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { GYM_TONE } from "./tone";

export interface SegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedProps<T extends string> {
  readonly label: string;
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** One choice out of a few; the pressed segment changes tone only, never weight or size. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  return (
    <fieldset
      className="grid min-w-0 gap-1.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            aria-pressed={pressed}
            className={cn(
              "min-h-9 truncate rounded-lg px-2 font-semibold text-xs md:px-3 md:text-sm",
              FOCUS_RING,
              pressed ? GYM_TONE.soft : "bg-muted text-foreground hover:bg-muted/70",
            )}
            key={option.value}
            onClick={() => onChange(option.value)}
            type="button"
          >
            {option.label}
          </button>
        );
      })}
    </fieldset>
  );
}
