"use client";

import { Button, Input } from "@anbase/components";
import { GYM_LIMITS } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { addTag, tagOptions, toggleTag } from "@/features/gym/exercise-draft";
import { hasName } from "@/features/gym/library-filter";
import { ChipGroup, ToggleChip } from "./chips";

export interface TagPickerProps {
  readonly label: string;
  readonly library: readonly string[];
  readonly selected: readonly string[];
  readonly onChange: (names: readonly string[]) => void;
  readonly createLabel: string;
  readonly placeholder: string;
  readonly hint?: string;
}

/** Tags as chips to switch on and off, plus a field that creates a new one by name. */
export function TagPicker({
  label,
  library,
  selected,
  onChange,
  createLabel,
  placeholder,
  hint,
}: TagPickerProps) {
  const t = useTranslations("gym.common");
  const [draft, setDraft] = useState("");
  const options = tagOptions(library, selected);

  function create() {
    onChange(addTag(selected, draft));
    setDraft("");
  }

  return (
    <div className="flex flex-col gap-2">
      <ChipGroup label={label}>
        <span aria-hidden className="w-full font-medium text-sm">
          {label}
        </span>
        {options.map((name) => (
          <ToggleChip
            key={name}
            onClick={() => onChange(toggleTag(selected, name))}
            pressed={hasName(selected, name)}
          >
            {name}
          </ToggleChip>
        ))}
      </ChipGroup>
      <div className="flex gap-2">
        <Input
          aria-label={createLabel}
          className="min-w-0 flex-1"
          maxLength={GYM_LIMITS.nameMax}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            create();
          }}
          placeholder={placeholder}
          size="lg"
          value={draft}
        />
        <Button disabled={draft.trim() === ""} onClick={create} size="lg" type="button">
          {t("add")}
        </Button>
      </div>
      {hint === undefined ? null : <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}
