"use client";

import { Button, Input } from "@anbase/components";
import { PAGE_LIMITS } from "@khizana/shared/host";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useState } from "react";
import { useCreateSpace } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { newPagePath } from "@/lib/routes";

/** Names a new space and opens its empty root page, ready to write in. */
export function CreateSpaceForm() {
  const t = useTranslations("pages");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const create = useCreateSpace(workspace.id);
  const [name, setName] = useState("");
  const inputId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "") return;
    create.mutate(trimmed, {
      onSuccess: (space) => router.push(newPagePath(workspace.slug, space.rootPageId)),
    });
  }

  return (
    <form className="flex w-full max-w-sm items-end gap-2" onSubmit={submit}>
      <div className="flex flex-1 flex-col gap-1 text-start">
        <label className="font-medium text-sm" htmlFor={inputId}>
          {t("spaceName")}
        </label>
        <Input
          id={inputId}
          maxLength={PAGE_LIMITS.spaceNameChars}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("spaceNamePlaceholder")}
          value={name}
        />
      </div>
      <Button disabled={create.isPending || name.trim() === ""} type="submit">
        <Plus aria-hidden />
        {create.isPending ? t("creatingSpace") : t("createSpace")}
      </Button>
    </form>
  );
}
