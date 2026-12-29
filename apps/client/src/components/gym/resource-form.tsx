"use client";

import { Button, Input } from "@anbase/components";
import { GYM_LIMITS } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useState } from "react";
import { type ResourceLink, readLink } from "@/features/gym/resource-link";

export interface ResourceFormProps {
  readonly pending: boolean;
  readonly failed: boolean;
  readonly onAdd: (link: ResourceLink) => Promise<unknown>;
}

// Not a <form>: it also sits inside the exercise form, and forms cannot nest.
/** A title and an http(s) link; nothing is uploaded, only the link is kept. */
export function ResourceForm({ pending, failed, onAdd }: ResourceFormProps) {
  const t = useTranslations("gym.resource");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState(false);

  async function submit() {
    const link = readLink(title, url);
    setInvalid(link === null);
    if (link === null) return;
    await onAdd(link);
    setTitle("");
    setUrl("");
  }

  const send = () => void submit().catch(() => undefined);
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    send();
  };

  return (
    <div className="flex flex-col gap-2">
      <Input
        aria-label={t("title")}
        maxLength={GYM_LIMITS.nameMax}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={onEnter}
        placeholder={t("titlePlaceholder")}
        size="lg"
        value={title}
      />
      <div className="flex gap-2">
        <Input
          aria-label={t("url")}
          className="min-w-0 flex-1"
          inputMode="url"
          maxLength={GYM_LIMITS.urlMax}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={onEnter}
          placeholder={t("urlPlaceholder")}
          size="lg"
          type="url"
          value={url}
        />
        <Button disabled={pending} onClick={send} size="lg" type="button" variant="secondary">
          {t("add")}
        </Button>
      </div>
      <p aria-live="polite" className="text-destructive text-sm empty:hidden">
        {invalid ? t("invalid") : null}
        {failed ? t("failed") : null}
      </p>
    </div>
  );
}
