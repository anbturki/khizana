"use client";

import { ToggleGroup, ToggleGroupItem } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, cn } from "@anbase/ui";

export interface SegmentedToggleProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly labelOf: (option: T) => string;
}

/** One choice of a few; the selected one differs by tone only, never by size or weight. */
export function SegmentedToggle<T extends string>({
  label,
  options,
  value,
  onChange,
  labelOf,
}: SegmentedToggleProps<T>) {
  function choose(next: string) {
    const option = options.find((candidate) => candidate === next);
    if (option !== undefined) onChange(option);
  }

  return (
    <ToggleGroup
      aria-label={label}
      className="gap-0.5 self-start rounded-lg bg-muted p-0.5"
      onValueChange={choose}
      type="single"
      value={value}
    >
      {options.map((option) => (
        <ToggleGroupItem
          className={cn(
            CONTROL_HEIGHT_CLASSES.xs,
            "min-w-0 rounded-md px-2 text-xs text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground",
          )}
          key={option}
          value={option}
        >
          {labelOf(option)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
