"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import type { TaskGroupBy } from "@khizana/shared/work";
import { ArrowRightLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ProjectView } from "@/features/work/api";
import { type BoardColumn, canMove, groupRows, movePatch } from "@/features/work/board";
import { useUpdateTasks } from "@/features/work/hooks";
import { WORK_PARAMS } from "@/features/work/params";
import type { TaskRow } from "@/features/work/rows";
import { useOverlay } from "@/lib/use-overlay";
import { GroupLabel } from "./group-label";
import { DueDate, PriorityMark, StatusDot } from "./task-marks";
import { WORK_SURFACE } from "./tone";

const DRAG_TYPE = "text/plain";

export interface TaskBoardProps {
  readonly rows: readonly TaskRow[];
  readonly groupBy: TaskGroupBy;
  readonly project: ProjectView | null;
  readonly projects: readonly ProjectView[];
}

/**
 * Columns scroll sideways with snap on a phone. A card drags between columns on a pointer, and
 * its Move menu does the same by tap or keyboard.
 */
export function TaskBoard({ rows, groupBy, project, projects }: TaskBoardProps) {
  const update = useUpdateTasks();
  const columns = groupRows(rows, groupBy, project);
  const movable = canMove(groupBy);
  const values = columns.map((column) => column.value);

  function move(key: string, value: string | null) {
    const row = rows.find((candidate) => candidate.key === key);
    if (row === undefined) return;
    const patch = movePatch(row, groupBy, value, projects);
    if (patch === null) return;
    update.mutate({ keys: [key], patch });
  }

  return (
    <div className="-mx-3 flex min-h-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-2 md:mx-0 md:px-0">
      {columns.map((column) => (
        <Column
          by={groupBy}
          column={column}
          key={column.value ?? ""}
          movable={movable}
          onMove={move}
          values={values}
        />
      ))}
    </div>
  );
}

interface ColumnProps {
  readonly by: TaskGroupBy;
  readonly column: BoardColumn;
  readonly values: readonly (string | null)[];
  readonly movable: boolean;
  readonly onMove: (key: string, value: string | null) => void;
}

function Column({ by, column, values, movable, onMove }: ColumnProps) {
  const t = useTranslations("work");
  const [over, setOver] = useState(false);
  const label = column.value ?? t("group.none");
  return (
    <section
      aria-label={label}
      className={cn(
        "flex w-[85%] shrink-0 snap-start flex-col gap-1.5 p-1.5 sm:w-72",
        WORK_SURFACE.column,
        over && "bg-tint-indigo",
      )}
      onDragLeave={() => setOver(false)}
      onDragOver={(event) => {
        if (!movable) return;
        event.preventDefault();
        setOver(true);
      }}
      onDrop={(event) => {
        setOver(false);
        const key = event.dataTransfer.getData(DRAG_TYPE);
        if (key !== "") onMove(key, column.value);
      }}
    >
      <h3 className="flex items-center gap-2 px-1.5 pt-1 font-medium text-xs">
        {column.category === null ? null : <StatusDot category={column.category} />}
        <GroupLabel by={by} value={column.value} />
        <span className="text-muted-foreground tabular-nums">{column.tasks.length}</span>
      </h3>
      <ul className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
        {column.tasks.map((row) => (
          <BoardCard
            by={by}
            current={column.value}
            key={row.key}
            movable={movable}
            onMove={onMove}
            row={row}
            values={values}
          />
        ))}
      </ul>
    </section>
  );
}

interface BoardCardProps {
  readonly by: TaskGroupBy;
  readonly row: TaskRow;
  readonly current: string | null;
  readonly values: readonly (string | null)[];
  readonly movable: boolean;
  readonly onMove: (key: string, value: string | null) => void;
}

function BoardCard({ by, row, current, values, movable, onMove }: BoardCardProps) {
  const t = useTranslations("work.board");
  const task = useOverlay(WORK_PARAMS.task);
  const targets = values.filter((value) => value !== current && value !== null);
  return (
    <li
      className={cn("flex items-start gap-1 p-2", WORK_SURFACE.row)}
      draggable={movable}
      onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, row.key)}
    >
      <button
        className={cn("flex min-h-10 min-w-0 flex-1 flex-col gap-1 text-left", FOCUS_RING)}
        onClick={() => task.open(row.key)}
        type="button"
      >
        <span className="line-clamp-2 text-sm">{row.title}</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground text-xs">{row.key}</span>
          <PriorityMark priority={row.priority} />
          <DueDate category={row.category} due={row.due} />
        </span>
      </button>
      {movable && targets.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("moveTask", { key: row.key })}
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted",
              FOCUS_RING,
            )}
          >
            <ArrowRightLeft aria-hidden className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{t("moveTo")}</DropdownMenuLabel>
            {targets.map((value) => (
              <DropdownMenuItem key={value} onSelect={() => onMove(row.key, value)}>
                <GroupLabel by={by} value={value} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}
