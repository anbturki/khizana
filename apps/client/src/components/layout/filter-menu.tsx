"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  FilterTrigger,
} from "@anbase/components";
import { useState } from "react";

export interface FilterMenuProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly labelOf: (option: T) => string;
}

/** A labelled dropdown of one choice, shown as "Label Value". */
export function FilterMenu<T extends string>({
  label,
  options,
  value,
  onChange,
  labelOf,
}: FilterMenuProps<T>) {
  const [open, setOpen] = useState(false);

  function choose(next: string) {
    const option = options.find((candidate) => candidate === next);
    if (option !== undefined) onChange(option);
  }

  return (
    <DropdownMenu onOpenChange={setOpen} open={open}>
      <DropdownMenuTrigger asChild>
        <FilterTrigger
          className="bg-card"
          keyLabel={label}
          open={open}
          value={labelOf(value)}
          variant="ghost"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup onValueChange={choose} value={value}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {labelOf(option)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
