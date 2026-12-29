"use client";

import { Button, Input } from "@anbase/components";
import { WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";

export interface InlineNameProps {
  readonly label: string;
  readonly initial?: string;
  readonly submitLabel: string;
  readonly pending: boolean;
  readonly onSubmit: (name: string) => void;
  readonly onCancel?: () => void;
}

/** One name field with its button, for creating or renaming a record where it sits. */
export function InlineName({
  label,
  initial = "",
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: InlineNameProps) {
  const t = useTranslations("work.common");
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  return (
    <form
      className="flex min-w-0 flex-1 gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed === "") return;
        onSubmit(trimmed);
        if (onCancel === undefined) setName("");
      }}
    >
      <Input
        aria-label={label}
        className="min-w-0 flex-1"
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => setName(event.target.value)}
        placeholder={label}
        value={name}
      />
      <Button disabled={trimmed === "" || pending} type="submit" variant="secondary">
        {submitLabel}
      </Button>
      {onCancel === undefined ? null : (
        <Button onClick={onCancel} type="button" variant="ghost">
          {t("cancel")}
        </Button>
      )}
    </form>
  );
}
