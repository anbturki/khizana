"use client";

import { Button, ConfirmDialog, Input } from "@anbase/components";
import { WORK_LIMITS } from "@khizana/shared/work";
import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { MilestoneView } from "@/features/work/api";
import {
  useDeleteMilestone,
  useMilestones,
  useProjects,
  useTaskPages,
  useUpdateMilestone,
} from "@/features/work/hooks";
import { projectPath } from "@/features/work/routes";
import { ROW_FIELDS } from "@/features/work/rows";
import { TASK_PAGING, useTaskRows } from "@/features/work/use-task-rows";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { MilestoneProgress, milestoneCategory } from "./milestone-manager";
import { Quiet, Screen, ScreenHead } from "./screen";
import { CappedNotice, TaskList } from "./task-list";
import { DueDate } from "./task-marks";

/** `/a/work/milestones/<id>`: a milestone's progress and its tasks. */
export function MilestonePage({ milestoneId }: { milestoneId: string }) {
  const t = useTranslations("work.milestones");
  const milestones = useMilestones();
  if (milestones.isPending) return <LoadingRegion label={t("loading")} />;
  if (milestones.isError) {
    return <ErrorRegion error={milestones.error} onRetry={() => milestones.refetch()} />;
  }
  const milestone = milestones.data.milestones.find((item) => item.id === milestoneId);
  if (milestone === undefined) return <ErrorRegion error={new Error(t("notFound"))} />;
  return <MilestoneBody milestone={milestone} />;
}

function MilestoneBody({ milestone }: { milestone: MilestoneView }) {
  const t = useTranslations("work.milestones");
  const [editing, setEditing] = useState(false);
  const query = useTaskPages({
    filter: { project: [milestone.project], milestone: [milestone.name] },
    fields: [...ROW_FIELDS],
    limit: WORK_LIMITS.listMax,
  });
  const tasks = useTaskRows(query, TASK_PAGING.all);
  const { rows } = tasks;
  return (
    <Screen className="gap-4">
      <ScreenHead
        actions={
          <>
            <Button onClick={() => setEditing(!editing)} size="sm" type="button" variant="ghost">
              <Pencil aria-hidden />
              {t("edit")}
            </Button>
            <DeleteMilestone milestone={milestone} />
          </>
        }
        eyebrow={milestone.project}
        title={milestone.name}
      />
      <div className="flex flex-wrap items-center gap-3">
        <MilestoneProgress milestone={milestone} />
        <DueDate category={milestoneCategory(milestone)} due={milestone.due} />
        {milestone.completed ? (
          <span className="text-ink-teal text-xs">{t("completed")}</span>
        ) : null}
      </div>
      {editing ? <EditMilestone milestone={milestone} onDone={() => setEditing(false)} /> : null}
      {tasks.isPending ? <LoadingRegion label={t("loading")} /> : null}
      {tasks.error === null ? null : <ErrorRegion error={tasks.error} onRetry={tasks.refetch} />}
      {query.isSuccess && rows.length === 0 ? <Quiet>{t("noTasks")}</Quiet> : null}
      {tasks.capped ? <CappedNotice shown={rows.length} total={tasks.total} /> : null}
      {rows.length === 0 ? null : (
        <TaskList groupBy={null} onMore={null} project={null} rows={rows} total={tasks.total} />
      )}
    </Screen>
  );
}

function EditMilestone({ milestone, onDone }: { milestone: MilestoneView; onDone: () => void }) {
  const t = useTranslations("work.milestones");
  const common = useTranslations("work.common");
  const update = useUpdateMilestone();
  const [name, setName] = useState(milestone.name);
  const [due, setDue] = useState(milestone.due ?? "");
  return (
    <form
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(
          {
            project: milestone.project,
            milestone: milestone.id,
            name: name.trim(),
            due: due === "" ? null : due,
          },
          { onSuccess: onDone },
        );
      }}
    >
      <Input
        aria-label={t("name")}
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => setName(event.target.value)}
        value={name}
      />
      <Input
        aria-label={t("due")}
        onChange={(event) => setDue(event.target.value)}
        type="date"
        value={due}
      />
      <Button disabled={name.trim() === "" || update.isPending} type="submit" variant="secondary">
        {common("save")}
      </Button>
      {update.isError ? <p className="text-destructive text-xs">{update.error.message}</p> : null}
    </form>
  );
}

function DeleteMilestone({ milestone }: { milestone: MilestoneView }) {
  const t = useTranslations("work.milestones");
  const common = useTranslations("work.common");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const project = useProjects().data?.projects.find((item) => item.key === milestone.project);
  const remove = useDeleteMilestone();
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
        description={t("deleteText")}
        error={remove.error?.message ?? null}
        onConfirm={() =>
          remove.mutate(
            { project: milestone.project, milestone: milestone.id },
            {
              onSuccess: () => {
                if (project !== undefined) router.push(projectPath(workspace.slug, project.id));
              },
            },
          )
        }
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        title={t("deleteTitle", { name: milestone.name })}
        variant="destructive"
      />
    </>
  );
}
