"use client";

import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ProjectView } from "@/features/work/api";
import { useCreateLabel, useDeleteLabel, useUpdateLabel } from "@/features/work/hooks";
import { InlineName } from "./inline-name";
import { SectionTitle } from "./screen";
import { WORK_TONE } from "./tone";

export function LabelManager({ project }: { project: ProjectView }) {
  const t = useTranslations("work.labels");
  const common = useTranslations("work.common");
  const create = useCreateLabel();
  const update = useUpdateLabel();
  const remove = useDeleteLabel();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const target = project.labels.find((label) => label.id === renaming);
  const toDelete = project.labels.find((label) => label.id === deleting);
  const error = create.error ?? update.error;
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("title")}</SectionTitle>
      {project.labels.length === 0 ? (
        <p className="text-muted-foreground text-xs">{t("none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {project.labels.map((label) => (
            <li key={label.id}>
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    "inline-flex min-h-8 items-center rounded-full px-2.5 font-medium text-xs",
                    WORK_TONE.quiet,
                    FOCUS_RING,
                  )}
                >
                  {label.name}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => setRenaming(label.id)}>
                    {t("rename")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDeleting(label.id)}>
                    {t("delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}
      {target === undefined ? (
        <InlineName
          label={t("new")}
          onSubmit={(name) => create.mutate({ project: project.key, name })}
          pending={create.isPending}
          submitLabel={t("add")}
        />
      ) : (
        <InlineName
          initial={target.name}
          key={target.id}
          label={t("renameField", { name: target.name })}
          onCancel={() => setRenaming(null)}
          onSubmit={(name) =>
            update.mutate(
              { project: project.key, label: target.id, name },
              { onSuccess: () => setRenaming(null) },
            )
          }
          pending={update.isPending}
          submitLabel={common("save")}
        />
      )}
      {error === null ? null : <p className="text-destructive text-xs">{error.message}</p>}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText")}
        error={remove.error?.message ?? null}
        onConfirm={() => {
          if (toDelete === undefined) return;
          remove.mutate(
            { project: project.key, label: toDelete.id },
            { onSuccess: () => setDeleting(null) },
          );
        }}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        open={toDelete !== undefined}
        pending={remove.isPending}
        title={t("deleteTitle", { name: toDelete?.name ?? "" })}
        variant="destructive"
      />
    </section>
  );
}
