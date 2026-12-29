import { cn } from "@anbase/ui";
import { FOCUS_RING } from "@/components/layout/focus-ring";

export interface SegmentedChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T | null;
  readonly onChange: (value: T) => void;
}

/** Radio buttons drawn as segments; the chosen one changes tone only. */
export function SegmentedChoice<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedChoiceProps<T>) {
  return (
    <fieldset className="flex gap-0.5 rounded-[0.875rem] bg-background p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          className={cn(
            "cursor-pointer rounded-[0.625rem] px-3.5 py-2 font-semibold text-[13px] has-focus-visible:ring-2 has-focus-visible:ring-ring",
            option.value === value
              ? "bg-card text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          key={option.value}
        >
          <input
            checked={option.value === value}
            className={cn("sr-only", FOCUS_RING)}
            name={label}
            onChange={() => onChange(option.value)}
            type="radio"
            value={option.value}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
