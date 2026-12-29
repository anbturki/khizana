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
import { VIEW_KINDS, type ViewKind } from "@khizana/shared/work";
import { Bookmark, Ellipsis, ListFilter, Plus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ProjectView, SavedView } from "@/features/work/api";
import { useDeleteView } from "@/features/work/hooks";
import { countFilters, readFilter, WORK_PARAMS } from "@/features/work/params";
import { projectLabel } from "@/features/work/rows";
import { useWorkUrl } from "@/features/work/use-work-url";
import { useOverlay } from "@/lib/use-overlay";
import { ChoiceSelect } from "./choice-select";
import { ScreenHead } from "./screen";
import { Segmented } from "./segmented";
import { WORK_TONE } from "./tone";

function LayoutSwitch({ layout }: { layout: ViewKind }) {
  const t = useTranslations("work");
  const url = useWorkUrl();
  return (
    <Segmented
      label={t("tasks.layout")}
      onChange={(next) => url.push({ [WORK_PARAMS.layout]: next })}
      options={VIEW_KINDS.map((kind) => ({ value: kind, label: t(`kind.${kind}`) }))}
      value={layout}
    />
  );
}

function HeadActions() {
  const t = useTranslations("work.tasks");
  const find = useOverlay(WORK_PARAMS.find);
  const newTask = useOverlay(WORK_PARAMS.newTask);
  return (
    <>
      <Button
        aria-label={t("find")}
        onClick={() => find.open()}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Search aria-hidden />
      </Button>
      <Button className={WORK_TONE.strong} onClick={() => newTask.open()} type="button">
        <Plus aria-hidden />
        {t("newTask")}
      </Button>
    </>
  );
}

export interface TasksToolbarProps {
  readonly layout: ViewKind;
  readonly project: ProjectView | null;
  readonly projects: readonly ProjectView[];
}

export function TasksToolbar({ layout, project, projects }: TasksToolbarProps) {
  const t = useTranslations("work.tasks");
  const url = useWorkUrl();
  const filters = useOverlay(WORK_PARAMS.filters);
  const newView = useOverlay(WORK_PARAMS.newView);
  const active = countFilters(readFilter(url.params));
  return (
    <div className="flex flex-col gap-2">
      <ScreenHead
        actions={<HeadActions />}
        eyebrow={project === null ? undefined : project.key}
        title={project === null ? t("allTasks") : project.name}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <ChoiceSelect
          choices={projects.map((item) => ({ value: item.key, label: projectLabel(item) }))}
          className="w-full sm:w-56"
          label={t("project")}
          noneLabel={t("allProjects")}
          onChange={(key) =>
            url.replace({
              [WORK_PARAMS.project]: key ?? [],
              [WORK_PARAMS.label]: [],
              [WORK_PARAMS.milestone]: [],
            })
          }
          value={project?.key ?? null}
        />
        <LayoutSwitch layout={layout} />
        <Button
          aria-label={t("filters")}
          className={cn(active > 0 && WORK_TONE.soft)}
          onClick={() => filters.open()}
          type="button"
          variant="ghost"
        >
          <ListFilter aria-hidden />
          <span className="hidden sm:inline">{t("filters")}</span>
          {active > 0 ? <span className="tabular-nums">{active}</span> : null}
        </Button>
        <Button
          aria-label={t("saveView")}
          onClick={() => newView.open()}
          type="button"
          variant="ghost"
        >
          <Bookmark aria-hidden />
          <span className="hidden sm:inline">{t("saveView")}</span>
        </Button>
      </div>
    </div>
  );
}

export interface ViewToolbarProps {
  readonly viewId: string;
  readonly view: SavedView | null;
  readonly layout: ViewKind;
}

export function ViewToolbar({ viewId, view, layout }: ViewToolbarProps) {
  const t = useTranslations("work.views");
  return (
    <div className="flex flex-col gap-2">
      <ScreenHead
        actions={<HeadActions />}
        eyebrow={t("savedView")}
        title={view?.name ?? t("loading")}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <LayoutSwitch layout={layout} />
        <ViewMenu view={view} viewId={viewId} />
      </div>
    </div>
  );
}

function ViewMenu({ viewId, view }: { viewId: string; view: SavedView | null }) {
  const t = useTranslations("work.views");
  const common = useTranslations("work.common");
  const url = useWorkUrl();
  const edit = useOverlay(WORK_PARAMS.editView);
  const remove = useDeleteView();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={t("menu")} size="icon" type="button" variant="ghost">
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => edit.open(viewId)}>{t("edit")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setConfirming(true)}>{t("delete")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText")}
        error={remove.error?.message ?? null}
        onConfirm={() =>
          remove.mutate(viewId, {
            onSuccess: () => {
              setConfirming(false);
              url.replace({ [WORK_PARAMS.view]: [], [WORK_PARAMS.layout]: [] });
            },
          })
        }
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        title={t("deleteTitle", { name: view?.name ?? "" })}
        variant="destructive"
      />
    </>
  );
}
