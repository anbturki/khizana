"use client";

import { Button, Input } from "@anbase/components";
import {
  ASSIGNEE_ME,
  PRIORITIES,
  SORT_DIRECTIONS,
  STATUS_CATEGORIES,
  TASK_SORT_FIELDS,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useMilestones, useProjects } from "@/features/work/hooks";
import {
  clearedFilters,
  readFilter,
  readOrder,
  readProjectKey,
  WORK_PARAMS,
  type WorkParam,
} from "@/features/work/params";
import { useWorkUrl } from "@/features/work/use-work-url";
import { useWorkspaceMembers } from "@/features/workspaces/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ChipGroup, ToggleChip, toggled } from "./chips";
import { ChoiceSelect } from "./choice-select";
import { Panel } from "./panel";

/** Every filter in one sheet; each change applies at once and lives in the URL. */
export function FilterSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("work.filters");
  const url = useWorkUrl();
  const filter = readFilter(url.params);
  const order = readOrder(url.params);
  const projectKey = readProjectKey(url.params);

  function set(param: WorkParam, values: readonly string[]) {
    url.replace({ [param]: values });
  }

  return (
    <Panel
      footer={
        <>
          <Button onClick={() => url.replace(clearedFilters())} type="button" variant="ghost">
            {t("clear")}
          </Button>
          <Button onClick={onClose} type="button">
            {t("done")}
          </Button>
        </>
      }
      onClose={onClose}
      title={t("title")}
    >
      <Input
        aria-label={t("text")}
        defaultValue={filter.text ?? ""}
        maxLength={WORK_LIMITS.textQueryMax}
        onChange={(event) => set(WORK_PARAMS.text, [event.target.value])}
        placeholder={t("text")}
      />
      <ClosedChips
        label={t("category")}
        onChange={(values) => set(WORK_PARAMS.category, values)}
        options={STATUS_CATEGORIES}
        selected={filter.category ?? []}
        translate={(value) => `category.${value}`}
      />
      <ClosedChips
        label={t("priority")}
        onChange={(values) => set(WORK_PARAMS.priority, values)}
        options={PRIORITIES}
        selected={filter.priority ?? []}
        translate={(value) => `priority.${value}`}
      />
      <AssigneeChips
        onChange={(values) => set(WORK_PARAMS.assignee, values)}
        selected={filter.assignee ?? []}
      />
      {projectKey === null ? (
        <p className="text-muted-foreground text-xs">{t("pickProject")}</p>
      ) : (
        <ProjectChips
          labels={filter.label ?? []}
          milestones={filter.milestone ?? []}
          onLabels={(values) => set(WORK_PARAMS.label, values)}
          onMilestones={(values) => set(WORK_PARAMS.milestone, values)}
          projectKey={projectKey}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <ChoiceSelect
          choices={TASK_SORT_FIELDS.map((field) => ({ value: field, label: t(`sort.${field}`) }))}
          label={t("sortBy")}
          onChange={(value) => set(WORK_PARAMS.sort, value === null ? [] : [value])}
          value={order.field}
        />
        <ChoiceSelect
          choices={SORT_DIRECTIONS.map((direction) => ({
            value: direction,
            label: t(`direction.${direction}`),
          }))}
          label={t("direction.label")}
          onChange={(value) => set(WORK_PARAMS.direction, value === null ? [] : [value])}
          value={order.direction}
        />
      </div>
    </Panel>
  );
}

interface ClosedChipsProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly selected: readonly T[];
  readonly onChange: (values: readonly T[]) => void;
  readonly translate: (value: T) => string;
}

function ClosedChips<T extends string>({
  label,
  options,
  selected,
  onChange,
  translate,
}: ClosedChipsProps<T>) {
  const t = useTranslations("work");
  return (
    <ChipGroup label={label}>
      {options.map((option) => (
        <ToggleChip
          key={option}
          onClick={() => onChange(toggled(selected, option))}
          pressed={selected.includes(option)}
        >
          {t(translate(option))}
        </ToggleChip>
      ))}
    </ChipGroup>
  );
}

function AssigneeChips({
  selected,
  onChange,
}: {
  selected: readonly string[];
  onChange: (values: readonly string[]) => void;
}) {
  const t = useTranslations("work.filters");
  const { workspace, user } = useWorkspace();
  const members = useWorkspaceMembers(workspace.id).data?.data ?? [];
  const others = members.filter((member) => member.userId !== user.id);
  return (
    <ChipGroup label={t("assignee")}>
      <ToggleChip
        onClick={() => onChange(toggled(selected, ASSIGNEE_ME))}
        pressed={selected.includes(ASSIGNEE_ME)}
      >
        {t("me")}
      </ToggleChip>
      {others.map((member) => (
        <ToggleChip
          key={member.userId}
          onClick={() => onChange(toggled(selected, member.userId))}
          pressed={selected.includes(member.userId)}
        >
          {member.name}
        </ToggleChip>
      ))}
    </ChipGroup>
  );
}

interface ProjectChipsProps {
  readonly projectKey: string;
  readonly labels: readonly string[];
  readonly milestones: readonly string[];
  readonly onLabels: (values: readonly string[]) => void;
  readonly onMilestones: (values: readonly string[]) => void;
}

function ProjectChips({
  projectKey,
  labels,
  milestones,
  onLabels,
  onMilestones,
}: ProjectChipsProps) {
  const t = useTranslations("work.filters");
  const project = useProjects().data?.projects.find((item) => item.key === projectKey);
  const projectMilestones = useMilestones(projectKey).data?.milestones ?? [];
  return (
    <>
      {project === undefined || project.labels.length === 0 ? null : (
        <ChipGroup label={t("label")}>
          {project.labels.map((label) => (
            <ToggleChip
              key={label.id}
              onClick={() => onLabels(toggled(labels, label.name))}
              pressed={labels.includes(label.name)}
            >
              {label.name}
            </ToggleChip>
          ))}
        </ChipGroup>
      )}
      {projectMilestones.length === 0 ? null : (
        <ChipGroup label={t("milestone")}>
          {projectMilestones.map((milestone) => (
            <ToggleChip
              key={milestone.id}
              onClick={() => onMilestones(toggled(milestones, milestone.name))}
              pressed={milestones.includes(milestone.name)}
            >
              {milestone.name}
            </ToggleChip>
          ))}
        </ChipGroup>
      )}
    </>
  );
}
