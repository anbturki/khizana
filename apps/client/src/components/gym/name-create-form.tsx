"use client";

import { Button, Input } from "@anbase/components";
import { GYM_LIMITS } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { useState } from "react";

export interface NameCreateFormProps {
  readonly label: string;
  readonly placeholder: string;
  readonly pending: boolean;
  readonly failed: boolean;
  readonly onCreate: (name: string) => Promise<unknown>;
}

/** A name field and an Add button; the field clears once the name is saved. */
export function NameCreateForm({
  label,
  placeholder,
  pending,
  failed,
  onCreate,
}: NameCreateFormProps) {
  const t = useTranslations("gym.common");
  const [name, setName] = useState("");
  async function submit() {
    const trimmed = name.trim();
    if (trimmed === "") return;
    await onCreate(trimmed);
    setName("");
  }
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit().catch(() => undefined);
      }}
    >
      <div className="flex gap-2">
        <Input
          aria-label={label}
          className="min-w-0 flex-1"
          maxLength={GYM_LIMITS.nameMax}
          onChange={(event) => setName(event.target.value)}
          placeholder={placeholder}
          size="lg"
          value={name}
        />
        <Button disabled={pending || name.trim() === ""} size="lg" type="submit">
          {t("add")}
        </Button>
      </div>
      {failed ? (
        <p className="text-destructive text-sm" role="alert">
          {t("saveFailed")}
        </p>
      ) : null}
    </form>
  );
}
