"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, cn } from "@anbase/ui";
import { Search } from "lucide-react";
import type { RefObject } from "react";

export interface FilterFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  readonly shortcut?: string;
  readonly className?: string;
}

/** A search box that narrows what is already on screen; focus changes only its border colour. */
export function FilterField({
  label,
  value,
  onChange,
  inputRef,
  shortcut,
  className,
}: FilterFieldProps) {
  return (
    <InputGroup className={cn(CONTROL_HEIGHT_CLASSES.sm, "shadow-none md:w-56", className)}>
      <InputGroupAddon>
        <Search aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        className="h-full"
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        ref={inputRef}
        value={value}
      />
      {shortcut === undefined ? null : (
        <InputGroupAddon align="inline-end">
          <kbd className="hidden font-sans text-muted-foreground text-xs md:inline">{shortcut}</kbd>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
