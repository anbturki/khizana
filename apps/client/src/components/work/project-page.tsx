"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { STATUS_CATEGORIES, VIEW_KIND } from "@khizana/shared/work";
import { KanbanSquare, LayoutList, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { ProjectView } from "@/features/work/api";
import { TASK_GROUP_BY } from "@/features/work/closed-sets";
import { useDeleteProject, useProjects, useTaskSummary } from "@/features/work/hooks";
import { WORK_PARAMS, WORK_SCREEN, workHref } from "@/features/work/params";
import { workBasePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useOverlay } from "@/lib/use-overlay";
import { Chip } from "./chips";
import { LabelManager } from "./label-manager";
import { MilestoneManager } from "./milestone-manager";
import { Screen, ScreenHead } from "./screen";
import { SpaceManager } from "./space-manager";
import { StatusManager } from "./status-manager";
import { StatusDot } from "./task-marks";

/** `/a/work/projects/<id>`: a project's structure, its milestones and a way into its tasks. */
export function ProjectPage({ projectId }: { projectId: string }) {
  const t = useTranslations("work.project");
  const projects = useProjects();
  if (projects.isPending) return <LoadingRegion label={t("loading")} />;
  if (projects.isError) {
    return <ErrorRegion error={projects.error} onRetry={() => projects.refetch()} />;
  }
  const project = projects.data.projects.find((item) => item.id === projectId);
  if (project === undefined) return <ErrorRegion error={new Error(t("notFound"))} />;
  return <ProjectBody project={project} />;
}

function ProjectBody({ project }: { project: ProjectView }) {
  const t = useTranslations("work.project");
  const { workspace } = useWorkspace();
  const base = workBasePath(workspace.slug);
  const edit = useOverlay(WORK_PARAMS.editProject);
  return (
    <Screen className="gap-5">
      <ScreenHead
        actions={
          <>
            <Button onClick={() => edit.open(project.key)} size="sm" type="button" variant="ghost">
              <Pencil aria-hidden />
              {t("edit")}
            </Button>
            <DeleteProject project={project} />
          </>
        }
        eyebrow={[project.key, project.area?.name].filter(Boolean).join(" / ")}
        title={project.name}
      />
      <div className="flex flex-wrap gap-1.5">
        <Button asChild size="sm" variant="secondary">
          <Link href={workHref(base, { [WORK_PARAMS.project]: project.key })}>
            <LayoutList aria-hidden />
            {t("tasks")}
          </Link>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link
            href={workHref(base, {
              [WORK_PARAMS.project]: project.key,
              [WORK_PARAMS.layout]: VIEW_KIND.board,
            })}
          >
            <KanbanSquare aria-hidden />
            {t("board")}
          </Link>
        </Button>
      </div>
      <CategoryCounts projectKey={project.key} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-5">
        <StatusManager project={project} />
        <MilestoneManager project={project} />
        <LabelManager project={project} />
        <SpaceManager project={project} />
      </div>
    </Screen>
  );
}

function CategoryCounts({ projectKey }: { projectKey: string }) {
  const t = useTranslations("work");
  const summary = useTaskSummary({ filter: { project: [projectKey] }, by: TASK_GROUP_BY.category });
  const groups = summary.data?.groups ?? [];
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {STATUS_CATEGORIES.map((category) => {
        const count = groups.find(([group]) => group === category)?.[1] ?? 0;
        if (count === 0) return null;
        return (
          <Chip key={category}>
            <StatusDot category={category} />
            {t(`category.${category}`)}
            <span className="tabular-nums">{count}</span>
          </Chip>
        );
      })}
    </div>
  );
}

function DeleteProject({ project }: { project: ProjectView }) {
  const t = useTranslations("work.project");
  const common = useTranslations("work.common");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const remove = useDeleteProject();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button onClick={() => setConfirming(true)} size="sm" type="button" variant="ghost">
        <Trash2 aria-hidden />
        {t("delete")}
      </Button>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText", { count: project.openTasks })}
        error={remove.error?.message ?? null}
        onConfirm={() =>
          remove.mutate(project.key, {
            onSuccess: () =>
              router.push(
                workHref(workBasePath(workspace.slug), {
                  [WORK_PARAMS.screen]: WORK_SCREEN.projects,
                }),
              ),
          })
        }
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        title={t("deleteTitle", { name: project.name })}
        variant="destructive"
      />
    </>
  );
}
