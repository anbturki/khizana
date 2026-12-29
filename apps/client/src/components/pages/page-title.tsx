"use client";

import { Input } from "@anbase/components";
import { PAGE_LIMITS } from "@khizana/shared/host";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useEffect, useRef } from "react";
import type { PageDetail } from "@/features/pages/api";
import { pageKeys, useRenamePage } from "@/features/pages/hooks";
import { useJustCreated } from "@/features/pages/use-page-mode";
import { useWorkspace } from "@/features/workspaces/workspace-context";

const TITLE_TYPE = "text-2xl font-bold tracking-tight md:text-3xl";

function blurOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") event.currentTarget.blur();
}

export interface PageTitleProps {
  readonly page: PageDetail;
  readonly editing: boolean;
}

/** A heading to read, or a bordered field that renames the page when it loses focus. */
export function PageTitle({ page, editing }: PageTitleProps) {
  const t = useTranslations("pages");
  const queryClient = useQueryClient();
  const { workspace } = useWorkspace();
  const rename = useRenamePage(workspace.id, page);
  const field = useRef<HTMLInputElement>(null);
  const justCreated = useJustCreated();

  useEffect(() => {
    if (!editing || !justCreated) return;
    field.current?.focus();
    field.current?.select();
  }, [editing, justCreated]);

  if (!editing) {
    const title = page.title === "" ? t("untitled") : page.title;
    return <h1 className={`${TITLE_TYPE} break-words`}>{title}</h1>;
  }

  function saveTitle(title: string) {
    if (title.trim() === page.title) return;
    rename.mutate(title, {
      onSuccess: (renamed) => queryClient.setQueryData(pageKeys.detail(page.id), renamed),
    });
  }

  return (
    <Input
      aria-label={t("titleLabel")}
      className={`h-auto rounded-xl px-3.5 py-2 ${TITLE_TYPE}`}
      defaultValue={page.title}
      maxLength={PAGE_LIMITS.titleChars}
      onBlur={(event) => saveTitle(event.currentTarget.value)}
      onKeyDown={blurOnEnter}
      placeholder={t("untitled")}
      ref={field}
    />
  );
}
