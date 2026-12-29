"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@anbase/components";
import { cn } from "@anbase/ui";

/** The value a select uses for "none of these"; real values never start with an underscore. */
export const NO_CHOICE = "_none";

export interface Choice {
  readonly value: string;
  readonly label: string;
}

export interface ChoiceSelectProps {
  readonly label: string;
  readonly value: string | null;
  readonly choices: readonly Choice[];
  readonly onChange: (value: string | null) => void;
  /** Offers "none" as the first choice when set, with this label. */
  readonly noneLabel?: string;
  readonly className?: string;
  readonly disabled?: boolean;
}

/** A dropdown over a known set: a closed set or the member's own records, never typed text. */
export function ChoiceSelect({
  label,
  value,
  choices,
  onChange,
  noneLabel,
  className,
  disabled = false,
}: ChoiceSelectProps) {
  return (
    <Select
      disabled={disabled}
      onValueChange={(next) => onChange(next === NO_CHOICE ? null : next)}
      value={value ?? NO_CHOICE}
    >
      <SelectTrigger aria-label={label} className={cn("min-w-0", className)}>
        <SelectValue placeholder={noneLabel ?? label} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel === undefined ? null : <SelectItem value={NO_CHOICE}>{noneLabel}</SelectItem>}
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
