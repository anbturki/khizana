"use client";

import { Input } from "@anbase/components";
import { PRIORITIES } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import type { ProjectView, TaskDetail, TaskPatch } from "@/features/work/api";
import { useMilestones, useProjects } from "@/features/work/hooks";
import { projectLabel } from "@/features/work/rows";
import { ChoiceSelect } from "./choice-select";
import { FieldGrid, FieldRow } from "./field-row";
import { LabelPicker } from "./label-picker";
import { MemberSelect } from "./member-select";

export interface TaskFieldsProps {
  readonly task: TaskDetail;
  readonly project: ProjectView;
  readonly save: (patch: TaskPatch) => void;
}

export function TaskFields({ task, project, save }: TaskFieldsProps) {
  const t = useTranslations("work");
  const projects = useProjects().data?.projects ?? [];
  const milestones = useMilestones(project.key).data?.milestones ?? [];
  const statuses = [...project.statuses].sort((a, b) => a.position - b.position);

  function moveTo(key: string | null) {
    if (key === null || key === task.project) return;
    save({ project: key });
  }
  return (
    <div className="flex flex-col gap-3">
      <FieldGrid>
        <FieldRow label={t("fields.status")}>
          <ChoiceSelect
            choices={statuses.map((item) => ({ value: item.name, label: item.name }))}
            label={t("fields.status")}
            onChange={(status) => {
              if (status !== null) save({ status });
            }}
            value={task.status}
          />
        </FieldRow>
        <FieldRow label={t("fields.priority")}>
          <ChoiceSelect
            choices={PRIORITIES.map((item) => ({ value: item, label: t(`priority.${item}`) }))}
            label={t("fields.priority")}
            onChange={(value) => {
              const priority = PRIORITIES.find((item) => item === value);
              if (priority !== undefined) save({ priority });
            }}
            value={task.priority}
          />
        </FieldRow>
        <FieldRow label={t("fields.due")}>
          <Input
            aria-label={t("fields.due")}
            defaultValue={task.due ?? ""}
            key={task.due}
            onBlur={(event) => {
              const due = event.target.value === "" ? null : event.target.value;
              if (due !== task.due) save({ due });
            }}
            type="date"
          />
        </FieldRow>
        <FieldRow label={t("fields.assignee")}>
          <MemberSelect onChange={(assignee) => save({ assignee })} value={task.assignee} />
        </FieldRow>
        <FieldRow label={t("fields.milestone")}>
          <ChoiceSelect
            choices={milestones.map((item) => ({ value: item.name, label: item.name }))}
            label={t("fields.milestone")}
            noneLabel={t("fields.noMilestone")}
            onChange={(milestone) => save({ milestone })}
            value={task.milestone}
          />
        </FieldRow>
        <FieldRow label={t("fields.project")}>
          <ChoiceSelect
            choices={projects
              .filter((item) => item.statuses.length > 0)
              .map((item) => ({ value: item.key, label: projectLabel(item) }))}
            label={t("fields.project")}
            onChange={moveTo}
            value={task.project}
          />
        </FieldRow>
      </FieldGrid>
      <LabelPicker
        onChange={(labels) => save({ labels: [...labels] })}
        project={project}
        selected={task.labels}
      />
    </div>
  );
}
