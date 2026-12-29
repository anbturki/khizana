"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@anbase/components";

/** The value a select uses for "any"; real values never start with an underscore. */
const ANY = "_any";

export interface FilterChoice {
  readonly value: string;
  readonly label: string;
}

export interface FilterSelectProps {
  readonly label: string;
  readonly anyLabel: string;
  readonly value: string | null;
  readonly choices: readonly FilterChoice[];
  readonly onChange: (value: string | null) => void;
}

/** A dropdown over the workspace's own agents, addresses or domains, never typed text. */
export function FilterSelect({ label, anyLabel, value, choices, onChange }: FilterSelectProps) {
  const known = choices.some((choice) => choice.value === value);
  return (
    <Select
      onValueChange={(next) => onChange(next === ANY ? null : next)}
      value={known && value !== null ? value : ANY}
    >
      <SelectTrigger aria-label={label} className="min-w-0">
        <SelectValue placeholder={anyLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
