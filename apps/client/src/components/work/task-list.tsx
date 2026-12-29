"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import type { TaskGroupBy } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ProjectView } from "@/features/work/api";
import { groupRows } from "@/features/work/board";
import { WORK_PARAMS } from "@/features/work/params";
import type { TaskRow } from "@/features/work/rows";
import { useOverlay } from "@/lib/use-overlay";
import { GroupLabel } from "./group-label";
import { DueDate, PriorityMark, StatusDot } from "./task-marks";
import { WORK_SURFACE } from "./tone";

export function TaskRowItem({ row }: { row: TaskRow }) {
  const task = useOverlay(WORK_PARAMS.task);
  return (
    <li>
      <button
        className={cn(
          "flex min-h-10 w-full items-center gap-2 px-2.5 text-left text-sm hover:bg-muted/60",
          WORK_SURFACE.row,
          FOCUS_RING,
        )}
        onClick={() => task.open(row.key)}
        type="button"
      >
        <StatusDot category={row.category} label={row.status} />
        <span className="w-13 shrink-0 truncate font-mono text-muted-foreground text-xs sm:w-16">
          {row.key}
        </span>
        <span className="min-w-0 flex-1 truncate">{row.title}</span>
        <span className="hidden shrink-0 text-muted-foreground text-xs sm:inline">
          {row.status}
        </span>
        <PriorityMark priority={row.priority} />
        <span className="shrink-0 text-right empty:hidden sm:w-12 sm:empty:block">
          <DueDate category={row.category} due={row.due} />
        </span>
      </button>
    </li>
  );
}

export interface TaskListProps {
  readonly rows: readonly TaskRow[];
  readonly groupBy: TaskGroupBy | null;
  readonly project: ProjectView | null;
  readonly total: number;
  readonly onMore: (() => void) | null;
}

export function TaskList({ rows, groupBy, project, total, onMore }: TaskListProps) {
  const t = useTranslations("work.list");
  return (
    <div className="flex flex-col gap-3">
      {groupBy === null ? (
        <ul className="flex flex-col gap-1">
          {rows.map((row) => (
            <TaskRowItem key={row.key} row={row} />
          ))}
        </ul>
      ) : (
        groupRows(rows, groupBy, project).map((group) => (
          <section className="flex flex-col gap-1" key={group.value ?? ""}>
            <h3 className="flex items-center gap-2 px-1 font-medium text-muted-foreground text-xs">
              <GroupLabel by={groupBy} value={group.value} />
              <span className="tabular-nums">{group.tasks.length}</span>
            </h3>
            <ul className="flex flex-col gap-1">
              {group.tasks.map((row) => (
                <TaskRowItem key={`${group.value}-${row.key}`} row={row} />
              ))}
            </ul>
          </section>
        ))
      )}
      <div className="flex items-center justify-between gap-2 px-1 text-muted-foreground text-xs">
        <span>{t("shown", { shown: rows.length, total })}</span>
        {onMore === null ? null : (
          <Button onClick={onMore} size="sm" type="button" variant="ghost">
            {t("more")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function CappedNotice({ shown, total }: { shown: number; total: number }) {
  const t = useTranslations("work.list");
  return <p className="px-1 text-muted-foreground text-xs">{t("capped", { shown, total })}</p>;
}
