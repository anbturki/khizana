"use client";

import { CopyButton, Input, Label } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useId } from "react";

export interface CopyFieldProps {
  readonly label: string;
  readonly value: string;
  readonly description?: string;
}

/** A read-only value with a copy button, e.g. a key shown once or a setup command. */
export function CopyField({ label, value, description }: CopyFieldProps) {
  const t = useTranslations("agents");
  const id = useId();
  const descriptionId = `${id}-description`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          aria-describedby={description === undefined ? undefined : descriptionId}
          className="min-w-0 flex-1 font-mono"
          dir="ltr"
          id={id}
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          size="sm"
          value={value}
        />
        <CopyButton copiedLabel={t("copied")} label={t("copy")} text={value} />
      </div>
      {description === undefined ? null : (
        <p className="text-muted-foreground text-sm" id={descriptionId}>
          {description}
        </p>
      )}
    </div>
  );
}
