"use client";

import { type TaskGroupBy, VIEW_KIND, type ViewKind, WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { ProjectView } from "@/features/work/api";
import { defaultGrouping } from "@/features/work/board";
import { currentMonth, monthRange } from "@/features/work/calendar";
import { useProjects, useTaskPages, useViewPages } from "@/features/work/hooks";
import {
  readFilter,
  readLayout,
  readMonth,
  readOrder,
  readProjectKey,
  readSavedView,
  WORK_PARAMS,
} from "@/features/work/params";
import { ROW_FIELDS } from "@/features/work/rows";
import {
  TASK_PAGING,
  type TaskPaging,
  type TaskRowsState,
  useTaskRows,
} from "@/features/work/use-task-rows";
import { useWorkUrl } from "@/features/work/use-work-url";
import { FirstRun } from "./first-run";
import { NoStatuses, NoTasks } from "./no-tasks";
import { QuickCapture } from "./quick-capture";
import { Screen } from "./screen";
import { TaskBoard } from "./task-board";
import { TaskCalendar } from "./task-calendar";
import { CappedNotice, TaskList } from "./task-list";
import { TasksToolbar, ViewToolbar } from "./tasks-toolbar";

const LIST_PAGE = 50;

export function TasksScreen() {
  const t = useTranslations("work.tasks");
  const projects = useProjects();
  const url = useWorkUrl();
  if (projects.isPending) return <LoadingRegion label={t("loading")} />;
  if (projects.isError) {
    return <ErrorRegion error={projects.error} onRetry={() => projects.refetch()} />;
  }
  const all = projects.data.projects;
  if (all.length === 0) return <FirstRun />;
  const viewId = readSavedView(url.params);
  if (viewId !== null) return <SavedViewTasks key={viewId} projects={all} viewId={viewId} />;
  return <FilteredTasks projects={all} />;
}

function useMonth(): [string, (month: string) => void] {
  const url = useWorkUrl();
  const month = readMonth(url.params) ?? currentMonth();
  return [month, (next) => url.replace({ [WORK_PARAMS.month]: next })];
}

function pagingOf(layout: ViewKind): TaskPaging {
  return layout === VIEW_KIND.list ? TASK_PAGING.more : TASK_PAGING.all;
}

function FilteredTasks({ projects }: { projects: readonly ProjectView[] }) {
  const url = useWorkUrl();
  const [month, setMonth] = useMonth();
  const layout = readLayout(url.params);
  const projectKey = readProjectKey(url.params);
  const project = projects.find((candidate) => candidate.key === projectKey) ?? null;
  const filter = readFilter(url.params);
  const range = monthRange(month);
  const inCalendar = layout === VIEW_KIND.calendar;
  const paging = pagingOf(layout);
  const query = useTaskPages({
    filter: inCalendar ? { ...filter, dueFrom: range.from, dueTo: range.to } : filter,
    fields: [...ROW_FIELDS],
    sort: readOrder(url.params),
    limit: paging === TASK_PAGING.more ? LIST_PAGE : WORK_LIMITS.listMax,
  });
  const tasks = useTaskRows(query, paging);
  const groupBy = layout === VIEW_KIND.board ? defaultGrouping(project) : null;
  return (
    <Screen>
      <TasksToolbar layout={layout} project={project} projects={projects} />
      <QuickCapture project={project?.key ?? null} />
      {project !== null && project.statuses.length === 0 ? <NoStatuses project={project} /> : null}
      <TaskContent
        groupBy={groupBy}
        layout={layout}
        month={month}
        onMonth={setMonth}
        project={project}
        projects={projects}
        tasks={tasks}
      />
    </Screen>
  );
}

function SavedViewTasks({
  viewId,
  projects,
}: {
  viewId: string;
  projects: readonly ProjectView[];
}) {
  const url = useWorkUrl();
  const [month, setMonth] = useMonth();
  const query = useViewPages({ view: viewId, fields: [...ROW_FIELDS], limit: WORK_LIMITS.listMax });
  const view = query.data?.pages[0]?.view ?? null;
  const layout = url.params.has(WORK_PARAMS.layout)
    ? readLayout(url.params)
    : (view?.kind ?? VIEW_KIND.list);
  const tasks = useTaskRows(query, pagingOf(layout));
  const [onlyProject] = view?.filter.project ?? [];
  const singleProject = view?.filter.project?.length === 1 ? onlyProject : undefined;
  const project = projects.find((candidate) => candidate.key === singleProject) ?? null;
  const boardGrouping = view?.groupBy ?? defaultGrouping(project);
  const groupBy = layout === VIEW_KIND.board ? boardGrouping : (view?.groupBy ?? null);
  return (
    <Screen>
      <ViewToolbar layout={layout} view={view} viewId={viewId} />
      <TaskContent
        groupBy={groupBy}
        layout={layout}
        month={month}
        onMonth={setMonth}
        project={project}
        projects={projects}
        tasks={tasks}
      />
    </Screen>
  );
}

interface TaskContentProps {
  readonly layout: ViewKind;
  readonly tasks: TaskRowsState;
  readonly groupBy: TaskGroupBy | null;
  readonly project: ProjectView | null;
  readonly projects: readonly ProjectView[];
  readonly month: string;
  readonly onMonth: (month: string) => void;
}

function TaskContent(props: TaskContentProps) {
  const t = useTranslations("work.tasks");
  const { tasks } = props;
  if (tasks.isPending) return <LoadingRegion label={t("loading")} />;
  if (tasks.error !== null) return <ErrorRegion error={tasks.error} onRetry={tasks.refetch} />;
  if (props.layout === VIEW_KIND.list) {
    if (tasks.rows.length === 0) return <NoTasks />;
    return (
      <TaskList
        groupBy={props.groupBy}
        onMore={tasks.more}
        project={props.project}
        rows={tasks.rows}
        total={tasks.total}
      />
    );
  }
  return (
    <>
      {tasks.capped ? <CappedNotice shown={tasks.rows.length} total={tasks.total} /> : null}
      {props.layout === VIEW_KIND.board ? (
        <TaskBoard
          groupBy={props.groupBy ?? defaultGrouping(props.project)}
          project={props.project}
          projects={props.projects}
          rows={tasks.rows}
        />
      ) : (
        <TaskCalendar month={props.month} onMonth={props.onMonth} rows={tasks.rows} />
      )}
    </>
  );
}
