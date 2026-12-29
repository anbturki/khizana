"use client";

import { Button, EmptyState } from "@anbase/components";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ProjectView } from "@/features/work/api";
import { WORK_PARAMS } from "@/features/work/params";
import { projectPath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useOverlay } from "@/lib/use-overlay";

/** No task matches: bare and centred in the space the list would take. */
export function NoTasks() {
  const t = useTranslations("work.tasks");
  const form = useOverlay(WORK_PARAMS.newTask);
  return (
    <div className="flex flex-1 items-center justify-center">
      <EmptyState
        action={
          <Button onClick={() => form.open()} size="sm" type="button" variant="secondary">
            {t("newTask")}
          </Button>
        }
        description={t("emptyText")}
        title={t("emptyTitle")}
      />
    </div>
  );
}

/** A project takes tasks only once it has a status, so say where to add one. */
export function NoStatuses({ project }: { project: ProjectView }) {
  const t = useTranslations("work.tasks");
  const { workspace } = useWorkspace();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint-amber px-3 py-2 text-ink-amber text-sm">
      <span>{t("noStatuses", { key: project.key })}</span>
      <Button asChild size="sm" variant="ghost">
        <Link href={projectPath(workspace.slug, project.id)}>{t("addStatuses")}</Link>
      </Button>
    </div>
  );
}
