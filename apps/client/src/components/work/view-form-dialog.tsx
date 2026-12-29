"use client";

import { Button, Input } from "@anbase/components";
import {
  PRIORITIES,
  SORT_DIRECTIONS,
  STATUS_CATEGORIES,
  TASK_GROUP_BYS,
  TASK_SORT_FIELDS,
  type TaskGroupBy,
  VIEW_KINDS,
  type ViewKind,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { SavedView } from "@/features/work/api";
import { useCreateView, useProjects, useUpdateView, useViews } from "@/features/work/hooks";
import {
  clearedFilters,
  readFilter,
  readLayout,
  readOrder,
  type TaskFilterInput,
  type TaskOrder,
  WORK_PARAMS,
  type WorkLinkParams,
} from "@/features/work/params";
import { projectLabel } from "@/features/work/rows";
import { useWorkUrl } from "@/features/work/use-work-url";
import { ChipGroup, ToggleChip, toggled } from "./chips";
import { ChoiceSelect } from "./choice-select";
import { FieldGrid, FieldRow } from "./field-row";
import { Panel } from "./panel";
import { WORK_TONE } from "./tone";

interface ViewDraft {
  readonly name: string;
  readonly kind: ViewKind;
  readonly groupBy: TaskGroupBy | null;
  readonly order: TaskOrder;
  readonly filter: TaskFilterInput;
}

export interface ViewFormDialogProps {
  /** The view to edit, or null to save the screen's current filter as a new one. */
  readonly viewId: string | null;
  readonly onClose: () => void;
}

export function ViewFormDialog({ viewId, onClose }: ViewFormDialogProps) {
  const t = useTranslations("work.viewForm");
  const url = useWorkUrl();
  const view = useViews().data?.views.find((item) => item.id === viewId);
  if (viewId === null) {
    const draft: ViewDraft = {
      name: "",
      kind: readLayout(url.params),
      groupBy: null,
      order: readOrder(url.params),
      filter: readFilter(url.params),
    };
    return (
      <Panel onClose={onClose} title={t("newTitle")}>
        <ViewForm draft={draft} onSaved={(id) => url.replace(openView(id))} view={null} />
      </Panel>
    );
  }
  return (
    <Panel onClose={onClose} title={t("editTitle")}>
      {view === undefined ? null : <ViewForm draft={draftOf(view)} onSaved={onClose} view={view} />}
    </Panel>
  );
}

/** Leaves the dialog for the tasks screen running the view just saved. */
function openView(viewId: string): WorkLinkParams {
  return {
    ...clearedFilters(),
    [WORK_PARAMS.project]: [],
    [WORK_PARAMS.newView]: [],
    [WORK_PARAMS.screen]: [],
    [WORK_PARAMS.layout]: [],
    [WORK_PARAMS.view]: viewId,
  };
}

function draftOf(view: SavedView): ViewDraft {
  return {
    name: view.name,
    kind: view.kind,
    groupBy: view.groupBy,
    order: view.sort,
    filter: view.filter,
  };
}

function member<T extends string>(set: readonly T[], value: string | null): T | null {
  return set.find((item) => item === value) ?? null;
}

interface ViewFormProps {
  readonly draft: ViewDraft;
  readonly view: SavedView | null;
  readonly onSaved: (viewId: string) => void;
}

function ViewForm({ draft, view, onSaved }: ViewFormProps) {
  const t = useTranslations("work");
  const projects = useProjects().data?.projects ?? [];
  const create = useCreateView();
  const update = useUpdateView();
  const [name, setName] = useState(draft.name);
  const [kind, setKind] = useState(draft.kind);
  const [groupBy, setGroupBy] = useState(draft.groupBy);
  const [order, setOrder] = useState(draft.order);
  const [filter, setFilter] = useState(draft.filter);
  const error = create.error ?? update.error;
  const [project] = filter.project ?? [];

  function submit() {
    const fields = { name: name.trim(), kind, groupBy, sort: order, filter };
    if (view === null) {
      create.mutate(fields, { onSuccess: (result) => onSaved(result.view.id) });
      return;
    }
    update.mutate({ view: view.id, ...fields }, { onSuccess: (result) => onSaved(result.view.id) });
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
        aria-label={t("viewForm.name")}
        autoFocus
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("viewForm.name")}
        value={name}
      />
      <FieldGrid>
        <FieldRow label={t("viewForm.kind")}>
          <ChoiceSelect
            choices={VIEW_KINDS.map((item) => ({ value: item, label: t(`kind.${item}`) }))}
            label={t("viewForm.kind")}
            onChange={(value) => setKind(member(VIEW_KINDS, value) ?? kind)}
            value={kind}
          />
        </FieldRow>
        <FieldRow label={t("viewForm.groupBy")}>
          <ChoiceSelect
            choices={TASK_GROUP_BYS.map((item) => ({ value: item, label: t(`groupBy.${item}`) }))}
            label={t("viewForm.groupBy")}
            noneLabel={t("viewForm.noGrouping")}
            onChange={(value) => setGroupBy(member(TASK_GROUP_BYS, value))}
            value={groupBy}
          />
        </FieldRow>
        <FieldRow label={t("filters.sortBy")}>
          <ChoiceSelect
            choices={TASK_SORT_FIELDS.map((item) => ({
              value: item,
              label: t(`filters.sort.${item}`),
            }))}
            label={t("filters.sortBy")}
            onChange={(value) =>
              setOrder({ ...order, field: member(TASK_SORT_FIELDS, value) ?? order.field })
            }
            value={order.field}
          />
        </FieldRow>
        <FieldRow label={t("filters.direction.label")}>
          <ChoiceSelect
            choices={SORT_DIRECTIONS.map((item) => ({
              value: item,
              label: t(`filters.direction.${item}`),
            }))}
            label={t("filters.direction.label")}
            onChange={(value) =>
              setOrder({ ...order, direction: member(SORT_DIRECTIONS, value) ?? order.direction })
            }
            value={order.direction}
          />
        </FieldRow>
        <FieldRow label={t("viewForm.project")}>
          <ChoiceSelect
            choices={projects.map((item) => ({
              value: item.key,
              label: projectLabel(item),
            }))}
            label={t("viewForm.project")}
            noneLabel={t("tasks.allProjects")}
            onChange={(key) => setFilter({ ...filter, project: key === null ? undefined : [key] })}
            value={project ?? null}
          />
        </FieldRow>
      </FieldGrid>
      <ChipGroup label={t("filters.category")}>
        {STATUS_CATEGORIES.map((item) => (
          <ToggleChip
            key={item}
            onClick={() => {
              const next = toggled(filter.category ?? [], item);
              setFilter({ ...filter, category: next.length === 0 ? undefined : next });
            }}
            pressed={(filter.category ?? []).includes(item)}
          >
            {t(`category.${item}`)}
          </ToggleChip>
        ))}
      </ChipGroup>
      <ChipGroup label={t("filters.priority")}>
        {PRIORITIES.map((item) => (
          <ToggleChip
            key={item}
            onClick={() => {
              const next = toggled(filter.priority ?? [], item);
              setFilter({ ...filter, priority: next.length === 0 ? undefined : next });
            }}
            pressed={(filter.priority ?? []).includes(item)}
          >
            {t(`priority.${item}`)}
          </ToggleChip>
        ))}
      </ChipGroup>
      {error === null ? null : <p className="text-destructive text-sm">{error.message}</p>}
      <div className="flex justify-end">
        <Button
          className={WORK_TONE.strong}
          disabled={name.trim() === "" || create.isPending || update.isPending}
          type="submit"
        >
          {t("viewForm.save")}
        </Button>
      </div>
    </form>
  );
}
