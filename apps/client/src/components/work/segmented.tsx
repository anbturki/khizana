import { cn } from "@anbase/ui";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { WORK_TONE } from "./tone";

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
    <fieldset className="inline-flex min-w-0 gap-0.5 rounded-lg bg-muted p-0.5">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            aria-pressed={pressed}
            className={cn(
              "min-h-9 truncate rounded-md px-2.5 font-medium text-xs",
              FOCUS_RING,
              pressed ? WORK_TONE.soft : "text-muted-foreground hover:text-foreground",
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
