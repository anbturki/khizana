"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { Area, ProjectView } from "@/features/work/api";
import { useAreas, useProjects } from "@/features/work/hooks";
import { WORK_PARAMS } from "@/features/work/params";
import { projectPath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useOverlay } from "@/lib/use-overlay";
import { AreaHeading, NewAreaForm } from "./areas";
import { FirstRun } from "./first-run";
import { Screen, ScreenHead } from "./screen";
import { WORK_SURFACE, WORK_TONE } from "./tone";
import { TransferMenu } from "./transfer-menu";

export function ProjectsScreen() {
  const t = useTranslations("work.projects");
  const projects = useProjects();
  const areas = useAreas();
  const form = useOverlay(WORK_PARAMS.newProject);
  if (projects.isPending || areas.isPending) return <LoadingRegion label={t("loading")} />;
  if (projects.isError) {
    return <ErrorRegion error={projects.error} onRetry={() => projects.refetch()} />;
  }
  if (areas.isError) return <ErrorRegion error={areas.error} onRetry={() => areas.refetch()} />;
  const all = projects.data.projects;
  if (all.length === 0 && areas.data.areas.length === 0) return <FirstRun />;
  const loose = all.filter((project) => project.area === null);
  return (
    <Screen>
      <ScreenHead
        actions={
          <>
            <TransferMenu />
            <Button className={WORK_TONE.strong} onClick={() => form.open()} type="button">
              <Plus aria-hidden />
              {t("new")}
            </Button>
          </>
        }
        title={t("title")}
      />
      {areas.data.areas.map((area) => (
        <AreaGroup
          area={area}
          key={area.id}
          projects={all.filter((project) => project.area?.id === area.id)}
        />
      ))}
      {loose.length === 0 ? null : (
        <section className="flex flex-col gap-1">
          {areas.data.areas.length === 0 ? null : (
            <h3 className="px-1 font-medium text-muted-foreground text-xs">{t("noArea")}</h3>
          )}
          <ProjectRows projects={loose} />
        </section>
      )}
      <NewAreaForm />
    </Screen>
  );
}

function AreaGroup({ area, projects }: { area: Area; projects: readonly ProjectView[] }) {
  const t = useTranslations("work.projects");
  return (
    <section className="flex flex-col gap-1">
      <AreaHeading area={area} />
      {projects.length === 0 ? (
        <p className="px-1 text-muted-foreground text-xs">{t("emptyArea")}</p>
      ) : (
        <ProjectRows projects={projects} />
      )}
    </section>
  );
}

function ProjectRows({ projects }: { projects: readonly ProjectView[] }) {
  const t = useTranslations("work.projects");
  const { workspace } = useWorkspace();
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-1">
      {projects.map((project) => (
        <li key={project.id}>
          <Link
            className={cn(
              "flex min-h-11 items-center gap-2 px-3 text-sm hover:bg-muted/60",
              WORK_SURFACE.row,
              FOCUS_RING,
            )}
            href={projectPath(workspace.slug, project.id)}
          >
            <span className="w-14 shrink-0 font-mono text-muted-foreground text-xs">
              {project.key}
            </span>
            <span className="min-w-0 flex-1 truncate">{project.name}</span>
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
              {t("open", { count: project.openTasks })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
