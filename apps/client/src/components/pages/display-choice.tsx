"use client";

import { ToggleGroup, ToggleGroupItem } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, cn } from "@anbase/ui";
import type { ReactNode } from "react";

export interface DisplayChoiceProps<Option extends string> {
  readonly label: string;
  readonly options: readonly Option[];
  readonly value: Option;
  readonly onChange: (next: Option) => void;
  readonly text: (option: Option) => ReactNode;
  /** The option's spoken name, when its visible text is an abbreviation. */
  readonly name?: (option: Option) => string;
  readonly className?: string;
}

/** One of a few options as a segmented control; the chosen one differs by tone only. */
export function DisplayChoice<Option extends string>({
  label,
  options,
  value,
  onChange,
  text,
  name,
  className,
}: DisplayChoiceProps<Option>) {
  return (
    <ToggleGroup
      aria-label={label}
      className={cn("gap-0.5 rounded-xl bg-muted p-0.5", className)}
      onValueChange={(next) => {
        const chosen = options.find((option) => option === next);
        if (chosen !== undefined) onChange(chosen);
      }}
      type="single"
      value={value}
    >
      {options.map((option) => (
        <ToggleGroupItem
          aria-label={name?.(option)}
          className={cn(
            CONTROL_HEIGHT_CLASSES.sm,
            "min-w-7 rounded-lg px-3 text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-primary-text",
          )}
          key={option}
          value={option}
        >
          {text(option)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
