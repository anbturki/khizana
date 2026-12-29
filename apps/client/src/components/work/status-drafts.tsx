"use client";

import { Button, Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import {
  DEFAULT_STATUSES,
  STATUS_CATEGORIES,
  STATUS_CATEGORY,
  type StatusCategory,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { InfoTip } from "@/components/layout/info-tip";
import { ChoiceSelect } from "./choice-select";
import { SectionTitle } from "./screen";
import { StatusDot } from "./task-marks";
import { WORK_SURFACE } from "./tone";

export interface StatusDraft {
  readonly name: string;
  readonly category: StatusCategory;
}

export interface StatusDraftRow extends StatusDraft {
  readonly id: string;
}

export function defaultStatusDrafts(): StatusDraftRow[] {
  return DEFAULT_STATUSES.map((status) => ({ ...status, id: crypto.randomUUID() }));
}

export interface StatusDraftsProps {
  readonly statuses: readonly StatusDraftRow[];
  readonly onChange: (statuses: readonly StatusDraftRow[]) => void;
}

/** A new project's statuses, prefilled with one per category, each renamed or remapped in place. */
export function StatusDrafts({ statuses, onChange }: StatusDraftsProps) {
  const t = useTranslations("work.statuses");
  const change = (id: string, patch: Partial<StatusDraft>) =>
    onChange(statuses.map((status) => (status.id === id ? { ...status, ...patch } : status)));
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle info={<InfoTip label={t("about")}>{t("hint")}</InfoTip>}>
        {t("title")}
      </SectionTitle>
      <ul className="flex flex-col gap-1">
        {statuses.map((status) => (
          <DraftRow
            key={status.id}
            onCategory={(category) => change(status.id, { category })}
            onName={(name) => change(status.id, { name })}
            onRemove={() => onChange(statuses.filter((other) => other.id !== status.id))}
            status={status}
          />
        ))}
      </ul>
      <StatusAdder
        onAdd={(status) => {
          if (statuses.some((other) => other.name === status.name)) return;
          onChange([...statuses, { ...status, id: crypto.randomUUID() }]);
        }}
      />
    </section>
  );
}

interface DraftRowProps {
  readonly status: StatusDraftRow;
  readonly onName: (name: string) => void;
  readonly onCategory: (category: StatusCategory) => void;
  readonly onRemove: () => void;
}

function DraftRow({ status, onName, onCategory, onRemove }: DraftRowProps) {
  const t = useTranslations("work.statuses");
  return (
    <li className={cn("flex items-center gap-1.5 py-1 pr-1 pl-2.5", WORK_SURFACE.row)}>
      <StatusDot category={status.category} />
      <Input
        aria-label={t("name")}
        className="min-w-0 flex-1"
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => onName(event.target.value)}
        value={status.name}
      />
      <CategorySelect
        className="w-28 shrink-0"
        label={t("categoryOf", { name: status.name })}
        onChange={onCategory}
        value={status.category}
      />
      <Button
        aria-label={t("remove", { name: status.name })}
        onClick={onRemove}
        size="icon"
        type="button"
        variant="ghost"
      >
        <X aria-hidden />
      </Button>
    </li>
  );
}

interface CategorySelectProps {
  readonly label: string;
  readonly value: StatusCategory;
  readonly onChange: (category: StatusCategory) => void;
  readonly className?: string;
}

export function CategorySelect({ label, value, onChange, className }: CategorySelectProps) {
  const work = useTranslations("work");
  return (
    <ChoiceSelect
      choices={STATUS_CATEGORIES.map((item) => ({ value: item, label: work(`category.${item}`) }))}
      className={className}
      label={label}
      onChange={(next) => {
        const category = STATUS_CATEGORIES.find((item) => item === next);
        if (category !== undefined) onChange(category);
      }}
      value={value}
    />
  );
}

export function StatusAdder({
  onAdd,
  pending = false,
}: {
  onAdd: (status: StatusDraft) => void;
  pending?: boolean;
}) {
  const t = useTranslations("work.statuses");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<StatusCategory>(STATUS_CATEGORY.todo);

  function add() {
    const trimmed = name.trim();
    if (trimmed === "") return;
    onAdd({ name: trimmed, category });
    setName("");
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)_auto] gap-1.5">
      <Input
        aria-label={t("name")}
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add();
        }}
        placeholder={t("name")}
        value={name}
      />
      <CategorySelect label={t("category")} onChange={setCategory} value={category} />
      <Button
        disabled={name.trim() === "" || pending}
        onClick={add}
        type="button"
        variant="secondary"
      >
        {t("add")}
      </Button>
    </div>
  );
}
