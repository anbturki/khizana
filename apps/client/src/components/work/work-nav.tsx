"use client";

import { cn } from "@anbase/ui";
import { FolderKanban, LayoutList, type LucideIcon, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useProjects, useViews } from "@/features/work/hooks";
import { WORK_PARAMS, WORK_SCREEN, type WorkScreen, workHref } from "@/features/work/params";
import { workBasePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { WORK_TONE } from "./tone";

interface NavEntry {
  readonly screen: WorkScreen;
  readonly icon: LucideIcon;
}

const NAV: readonly NavEntry[] = [
  { screen: WORK_SCREEN.tasks, icon: LayoutList },
  { screen: WORK_SCREEN.projects, icon: FolderKanban },
  { screen: WORK_SCREEN.views, icon: SlidersHorizontal },
];

const SIDE_LINK = cn(
  "flex min-h-9 items-center gap-2 truncate rounded-md px-3 text-muted-foreground text-sm hover:text-foreground",
  FOCUS_RING,
);

/** Bottom tabs on a phone, a side column on wider screens; the current tab changes tone only. */
export function WorkNav({ screen }: { screen: WorkScreen }) {
  const t = useTranslations("work.nav");
  const { workspace } = useWorkspace();
  const base = workBasePath(workspace.slug);
  return (
    <nav
      aria-label={t("label")}
      className="order-last flex shrink-0 gap-0.5 p-1 @3xl:order-first @3xl:w-56 @3xl:flex-col @3xl:overflow-y-auto @3xl:p-3"
    >
      {NAV.map(({ screen: target, icon: Icon }) => {
        const current = target === screen;
        return (
          <Link
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex min-h-9 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg font-medium text-xs @3xl:min-h-9 @3xl:flex-none @3xl:flex-row @3xl:justify-start @3xl:gap-2 @3xl:px-3 @3xl:text-sm",
              FOCUS_RING,
              current ? WORK_TONE.soft : "text-muted-foreground hover:text-foreground",
            )}
            href={workHref(base, { [WORK_PARAMS.screen]: target })}
            key={target}
          >
            <Icon aria-hidden className="size-4" />
            {t(target)}
          </Link>
        );
      })}
      <SideLists base={base} />
    </nav>
  );
}

function SideLists({ base }: { base: string }) {
  const t = useTranslations("work.nav");
  const projects = useProjects().data?.projects ?? [];
  const views = useViews().data?.views ?? [];
  return (
    <div className="hidden flex-col gap-4 pt-4 @3xl:flex">
      {projects.length === 0 ? null : (
        <div className="flex flex-col gap-0.5">
          <span className="px-3 pb-1 font-medium text-muted-foreground text-xs">
            {t("projects")}
          </span>
          {projects.map((project) => (
            <Link
              className={SIDE_LINK}
              href={workHref(base, { [WORK_PARAMS.project]: project.key })}
              key={project.id}
            >
              <span className="font-mono text-xs">{project.key}</span>
              <span className="truncate">{project.name}</span>
            </Link>
          ))}
        </div>
      )}
      {views.length === 0 ? null : (
        <div className="flex flex-col gap-0.5">
          <span className="px-3 pb-1 font-medium text-muted-foreground text-xs">{t("views")}</span>
          {views.map((view) => (
            <Link
              className={SIDE_LINK}
              href={workHref(base, { [WORK_PARAMS.view]: view.id })}
              key={view.id}
            >
              <span className="truncate">{view.name}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
