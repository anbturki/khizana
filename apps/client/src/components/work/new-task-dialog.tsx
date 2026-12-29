"use client";

import { Button, Input } from "@anbase/components";
import { DEFAULT_PRIORITY, PRIORITIES, type Priority, WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { NewTaskInput, ProjectView } from "@/features/work/api";
import { useCreateTasks, useMilestones, useProjects } from "@/features/work/hooks";
import { projectLabel } from "@/features/work/rows";
import { ChoiceSelect } from "./choice-select";
import { FieldGrid, FieldRow } from "./field-row";
import { LabelPicker } from "./label-picker";
import { MemberSelect } from "./member-select";
import { Panel } from "./panel";
import { WORK_TONE } from "./tone";

export interface NewTaskDialogProps {
  readonly defaultProject: string | null;
  readonly onClose: () => void;
  readonly onCreated: (key: string) => void;
}

export function NewTaskDialog({ defaultProject, onClose, onCreated }: NewTaskDialogProps) {
  const t = useTranslations("work.newTask");
  const projects = useProjects().data?.projects ?? [];
  const [projectKey, setProjectKey] = useState<string | null>(defaultProject);
  const project =
    projects.find((item) => item.key === projectKey) ??
    projects.find((item) => item.statuses.length > 0) ??
    null;
  return (
    <Panel onClose={onClose} title={t("title")}>
      <ChoiceSelect
        choices={projects.map((item) => ({ value: item.key, label: projectLabel(item) }))}
        label={t("project")}
        onChange={setProjectKey}
        value={project?.key ?? null}
      />
      {project === null ? (
        <p className="text-muted-foreground text-sm">{t("noProject")}</p>
      ) : (
        <TaskForm key={project.key} onCreated={onCreated} project={project} />
      )}
    </Panel>
  );
}

function TaskForm({
  project,
  onCreated,
}: {
  project: ProjectView;
  onCreated: (key: string) => void;
}) {
  const t = useTranslations("work");
  const create = useCreateTasks();
  const milestones = useMilestones(project.key).data?.milestones ?? [];
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [priority, setPriority] = useState<Priority>(DEFAULT_PRIORITY);
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState<string | null>(null);
  const [labels, setLabels] = useState<readonly string[]>([]);
  const [milestone, setMilestone] = useState<string | null>(null);

  function submit() {
    const task: NewTaskInput = {
      project: project.key,
      title: title.trim(),
      status: status ?? undefined,
      priority,
      due: due === "" ? undefined : due,
      assignee: assignee ?? undefined,
      labels: [...labels],
      milestone: milestone ?? undefined,
    };
    create.mutate([task], {
      onSuccess: ({ keys }) => {
        const [key] = keys;
        if (key !== undefined) onCreated(key);
      },
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Input
        aria-label={t("newTask.taskTitle")}
        autoFocus
        maxLength={WORK_LIMITS.titleMax}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("newTask.taskTitle")}
        size="lg"
        value={title}
      />
      <FieldGrid>
        <FieldRow label={t("fields.status")}>
          <ChoiceSelect
            choices={project.statuses.map((item) => ({ value: item.name, label: item.name }))}
            label={t("fields.status")}
            noneLabel={t("newTask.inbox")}
            onChange={setStatus}
            value={status}
          />
        </FieldRow>
        <FieldRow label={t("fields.priority")}>
          <ChoiceSelect
            choices={PRIORITIES.map((item) => ({ value: item, label: t(`priority.${item}`) }))}
            label={t("fields.priority")}
            onChange={(value) =>
              setPriority(PRIORITIES.find((item) => item === value) ?? DEFAULT_PRIORITY)
            }
            value={priority}
          />
        </FieldRow>
        <FieldRow label={t("fields.due")}>
          <Input
            aria-label={t("fields.due")}
            onChange={(event) => setDue(event.target.value)}
            type="date"
            value={due}
          />
        </FieldRow>
        <FieldRow label={t("fields.assignee")}>
          <MemberSelect onChange={setAssignee} value={assignee} />
        </FieldRow>
        <FieldRow label={t("fields.milestone")}>
          <ChoiceSelect
            choices={milestones.map((item) => ({ value: item.name, label: item.name }))}
            label={t("fields.milestone")}
            noneLabel={t("fields.noMilestone")}
            onChange={setMilestone}
            value={milestone}
          />
        </FieldRow>
      </FieldGrid>
      <LabelPicker onChange={setLabels} project={project} selected={labels} />
      {create.isError ? <p className="text-destructive text-sm">{create.error.message}</p> : null}
      <div className="flex justify-end">
        <Button
          className={WORK_TONE.strong}
          disabled={title.trim() === "" || create.isPending}
          type="submit"
        >
          {t("newTask.create")}
        </Button>
      </div>
    </form>
  );
}
