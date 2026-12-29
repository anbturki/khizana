"use client";

import { Input } from "@anbase/components";
import { WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { TaskPatch, TaskRead } from "@/features/work/api";
import { useProjects, useTask, useUpdateTasks } from "@/features/work/hooks";
import { TaskActions } from "./task-actions";
import { TaskBodyPage } from "./task-body-page";
import { TaskFields } from "./task-fields";
import { TaskHistory } from "./task-history";
import { StatusDot } from "./task-marks";
import { TaskLinks, TaskParent, TaskSubtasks } from "./task-relations";

export interface TaskDetailProps {
  readonly taskKey: string;
  /** Shows "open as page" when the detail is an overlay. */
  readonly inOverlay: boolean;
  readonly onDeleted: () => void;
}

/** Everything about one task, edited in place: each change saves on its own. */
export function TaskDetail({ taskKey, inOverlay, onDeleted }: TaskDetailProps) {
  const t = useTranslations("work.task");
  const task = useTask(taskKey);
  if (task.isPending) return <LoadingRegion label={t("loading")} />;
  if (task.isError) return <ErrorRegion error={task.error} onRetry={() => task.refetch()} />;
  return <TaskBody inOverlay={inOverlay} onDeleted={onDeleted} read={task.data} />;
}

export function usePatchTask(key: string) {
  const update = useUpdateTasks();
  return {
    patch: (patch: TaskPatch) => update.mutate({ keys: [key], patch }),
    error: update.error,
    isPending: update.isPending,
  };
}

function TaskBody({
  read,
  inOverlay,
  onDeleted,
}: {
  read: TaskRead;
  inOverlay: boolean;
  onDeleted: () => void;
}) {
  const { task } = read;
  const project = useProjects().data?.projects.find((item) => item.key === task.project) ?? null;
  const save = usePatchTask(task.key);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 text-muted-foreground text-xs">
          <StatusDot category={task.category} />
          <span className="font-mono">{task.key}</span>
          <span>{task.status}</span>
        </span>
        <TitleField key={task.title} onSave={(title) => save.patch({ title })} title={task.title} />
      </div>
      {save.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {save.error.message}
        </p>
      )}
      {project === null ? null : <TaskFields project={project} save={save.patch} task={task} />}
      <TaskBodyPage body={read.body ?? null} task={task} />
      <TaskParent save={save.patch} task={task} />
      <TaskSubtasks subtasks={read.subtasks ?? []} task={task} />
      <TaskLinks links={read.links ?? null} taskKey={task.key} />
      <TaskHistory history={read.history ?? []} />
      <TaskActions inOverlay={inOverlay} onDeleted={onDeleted} taskKey={task.key} />
    </div>
  );
}

function TitleField({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const t = useTranslations("work.task");
  const [draft, setDraft] = useState(title);

  function commit() {
    const trimmed = draft.trim();
    if (trimmed === "" || trimmed === title) return;
    onSave(trimmed);
  }

  return (
    <Input
      aria-label={t("title")}
      className="font-semibold text-base"
      maxLength={WORK_LIMITS.titleMax}
      onBlur={commit}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
      size="lg"
      value={draft}
    />
  );
}
