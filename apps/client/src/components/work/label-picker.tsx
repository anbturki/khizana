"use client";

import { Button, Input } from "@anbase/components";
import { WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ProjectView } from "@/features/work/api";
import { useCreateLabel } from "@/features/work/hooks";
import { ChipGroup, ToggleChip, toggled } from "./chips";

export interface LabelPickerProps {
  readonly project: ProjectView;
  readonly selected: readonly string[];
  readonly onChange: (names: readonly string[]) => void;
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** The project's labels as chips, plus a field that adds a new label to the project and the task. */
export function LabelPicker({ project, selected, onChange }: LabelPickerProps) {
  const t = useTranslations("work.labels");
  const create = useCreateLabel();
  const [draft, setDraft] = useState("");

  function add() {
    const name = draft.trim();
    if (name === "") return;
    const existing = project.labels.find((label) => sameName(label.name, name));
    if (existing !== undefined) {
      onChange(selected.includes(existing.name) ? selected : [...selected, existing.name]);
      setDraft("");
      return;
    }
    create.mutate(
      { project: project.key, name },
      {
        onSuccess: () => {
          onChange([...selected, name]);
          setDraft("");
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ChipGroup label={t("title")}>
        {project.labels.length === 0 ? (
          <span className="text-muted-foreground text-xs">{t("none")}</span>
        ) : null}
        {project.labels.map((label) => (
          <ToggleChip
            key={label.id}
            onClick={() => onChange(toggled(selected, label.name))}
            pressed={selected.includes(label.name)}
          >
            {label.name}
          </ToggleChip>
        ))}
      </ChipGroup>
      <div className="flex gap-1.5">
        <Input
          aria-label={t("new")}
          className="min-w-0 flex-1"
          maxLength={WORK_LIMITS.nameMax}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
          placeholder={t("new")}
          value={draft}
        />
        <Button
          disabled={draft.trim() === "" || create.isPending}
          onClick={add}
          type="button"
          variant="secondary"
        >
          {t("add")}
        </Button>
      </div>
      {create.isError ? <p className="text-destructive text-xs">{create.error.message}</p> : null}
    </div>
  );
}
