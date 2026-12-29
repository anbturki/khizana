"use client";

import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import { ArrowDown, ArrowUp, Ellipsis, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { InfoTip } from "@/components/layout/info-tip";
import type { ProjectStatus, ProjectView } from "@/features/work/api";
import { useCreateStatus, useDeleteStatus, useUpdateStatus } from "@/features/work/hooks";
import { InlineName } from "./inline-name";
import { SectionTitle } from "./screen";
import { CategorySelect, StatusAdder } from "./status-drafts";
import { StatusDot } from "./task-marks";
import { WORK_SURFACE } from "./tone";

/** The project's board columns, in order, each mapped to a category. */
export function StatusManager({ project }: { project: ProjectView }) {
  const t = useTranslations("work.statuses");
  const create = useCreateStatus();
  const update = useUpdateStatus();
  const common = useTranslations("work.common");
  const remove = useDeleteStatus();
  const [deleting, setDeleting] = useState<ProjectStatus | null>(null);
  const statuses = [...project.statuses].sort((a, b) => a.position - b.position);
  const error = create.error ?? update.error;
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle info={<InfoTip label={t("about")}>{t("hint")}</InfoTip>}>
        {t("title")}
      </SectionTitle>
      <ul className="flex flex-col gap-1">
        {statuses.map((status, index) => (
          <StatusRow
            canDown={index < statuses.length - 1}
            canUp={index > 0}
            key={status.id}
            onCategory={(category) =>
              update.mutate({ project: project.key, status: status.id, category })
            }
            onDelete={() => setDeleting(status)}
            onMove={(step) =>
              update.mutate({
                project: project.key,
                status: status.id,
                position: statuses[index + step]?.position ?? status.position,
              })
            }
            onRename={(name) => update.mutate({ project: project.key, status: status.id, name })}
            status={status}
          />
        ))}
      </ul>
      <StatusAdder
        onAdd={(draft) => create.mutate({ project: project.key, ...draft })}
        pending={create.isPending}
      />
      {error === null ? null : <p className="text-destructive text-xs">{error.message}</p>}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText")}
        error={remove.error?.message ?? null}
        onConfirm={() => {
          if (deleting === null) return;
          remove.mutate(
            { project: project.key, status: deleting.id },
            { onSuccess: () => setDeleting(null) },
          );
        }}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        open={deleting !== null}
        pending={remove.isPending}
        title={t("deleteTitle", { name: deleting?.name ?? "" })}
        variant="destructive"
      />
    </section>
  );
}

interface StatusRowProps {
  readonly status: ProjectStatus;
  readonly canUp: boolean;
  readonly canDown: boolean;
  readonly onMove: (step: number) => void;
  readonly onRename: (name: string) => void;
  readonly onCategory: (category: ProjectStatus["category"]) => void;
  readonly onDelete: () => void;
}

const UP = -1;
const DOWN = 1;

function StatusRow({
  status,
  canUp,
  canDown,
  onMove,
  onRename,
  onCategory,
  onDelete,
}: StatusRowProps) {
  const t = useTranslations("work.statuses");
  const common = useTranslations("work.common");
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li>
        <InlineName
          initial={status.name}
          label={t("name")}
          onCancel={() => setEditing(false)}
          onSubmit={(name) => {
            onRename(name);
            setEditing(false);
          }}
          pending={false}
          submitLabel={common("save")}
        />
      </li>
    );
  }
  return (
    <li className={cn("flex min-h-10 items-center gap-1 px-2", WORK_SURFACE.row)}>
      <StatusDot category={status.category} />
      <span className="min-w-0 flex-1 truncate pl-1 text-sm">{status.name}</span>
      <CategorySelect
        className="w-28"
        label={t("categoryOf", { name: status.name })}
        onChange={onCategory}
        value={status.category}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("menu", { name: status.name })}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil aria-hidden />
            {t("rename")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canUp} onSelect={() => onMove(UP)}>
            <ArrowUp aria-hidden />
            {t("up")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canDown} onSelect={() => onMove(DOWN)}>
            <ArrowDown aria-hidden />
            {t("down")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onDelete}>
            <X aria-hidden />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
