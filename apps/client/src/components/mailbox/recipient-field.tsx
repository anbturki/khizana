"use client";

import { Button, Input, Label } from "@anbase/components";
import { MAILBOX_LIMITS } from "@khizana/mini-app-mailbox";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import {
  type RecipientField as Field,
  isEmail,
  newRecipient,
  type RecipientEntry,
} from "@/features/mailbox/sending";

export interface RecipientFieldProps {
  readonly field: Field;
  readonly entries: readonly RecipientEntry[];
  /** The fewest inputs the field keeps; `to` always keeps one. */
  readonly minEntries: number;
  readonly onChange: (entries: readonly RecipientEntry[]) => void;
}

/** One validated email input per recipient, up to the limit the api accepts for the field. */
export function RecipientField({ field, entries, minEntries, onChange }: RecipientFieldProps) {
  const t = useTranslations("mailbox.compose");
  const id = useId();
  const full = entries.length >= MAILBOX_LIMITS.recipientsMax;

  function update(key: string, value: string) {
    onChange(entries.map((entry) => (entry.key === key ? { key, value } : entry)));
  }

  function remove(key: string) {
    onChange(entries.filter((entry) => entry.key !== key));
  }

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1">
        <Label htmlFor={`${id}-0`}>{t(field)}</Label>
      </legend>
      {entries.map((entry, index) => (
        <RecipientInput
          canRemove={entries.length > minEntries}
          id={`${id}-${index}`}
          key={entry.key}
          onChange={(value) => update(entry.key, value)}
          onRemove={() => remove(entry.key)}
          value={entry.value}
        />
      ))}
      <div>
        <Button
          disabled={full}
          onClick={() => onChange([...entries, newRecipient()])}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("addRecipient", { field: t(field) })}
        </Button>
      </div>
    </fieldset>
  );
}

interface RecipientInputProps {
  readonly id: string;
  readonly value: string;
  readonly canRemove: boolean;
  readonly onChange: (value: string) => void;
  readonly onRemove: () => void;
}

function RecipientInput({ id, value, canRemove, onChange, onRemove }: RecipientInputProps) {
  const t = useTranslations("mailbox.compose");
  const invalid = value.trim() !== "" && !isEmail(value);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1">
        <Input
          aria-invalid={invalid}
          autoCapitalize="none"
          autoComplete="email"
          className="min-w-0 flex-1"
          id={id}
          maxLength={MAILBOX_LIMITS.addressMax}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t("recipientPlaceholder")}
          spellCheck={false}
          type="email"
          value={value}
        />
        {canRemove ? (
          <Button
            aria-label={t("removeRecipient")}
            onClick={onRemove}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden className="size-4" />
          </Button>
        ) : null}
      </div>
      {invalid ? <p className="text-destructive text-xs">{t("invalidEmail")}</p> : null}
    </div>
  );
}
