"use client";

import { Button, Input, Textarea } from "@anbase/components";
import { PROJECT_KEY_PATTERN, WORK_LIMITS } from "@khizana/shared/work";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { InfoTip } from "@/components/layout/info-tip";
import type { ProjectView } from "@/features/work/api";
import { useAreas, useCreateProject, useProjects, useUpdateProject } from "@/features/work/hooks";
import { WORK_PARAMS, workHref } from "@/features/work/params";
import { workBasePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ChoiceSelect } from "./choice-select";
import { FieldGrid, FieldRow } from "./field-row";
import { Panel } from "./panel";
import { defaultStatusDrafts, type StatusDraftRow, StatusDrafts } from "./status-drafts";
import { WORK_TONE } from "./tone";

export interface ProjectFormDialogProps {
  /** The project to edit, or null to create one. */
  readonly projectKey: string | null;
  readonly onClose: () => void;
}

export function ProjectFormDialog({ projectKey, onClose }: ProjectFormDialogProps) {
  const t = useTranslations("work.projectForm");
  const project = useProjects().data?.projects.find((item) => item.key === projectKey);
  const title = projectKey === null ? t("newTitle") : t("editTitle");
  return (
    <Panel onClose={onClose} title={title}>
      {projectKey === null ? <CreateProject /> : null}
      {project === undefined ? null : <EditProject onSaved={onClose} project={project} />}
    </Panel>
  );
}

function AreaSelect({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const t = useTranslations("work.projectForm");
  const areas = useAreas().data?.areas ?? [];
  return (
    <ChoiceSelect
      choices={areas.map((area) => ({ value: area.id, label: area.name }))}
      label={t("area")}
      noneLabel={t("noArea")}
      onChange={onChange}
      value={value}
    />
  );
}

// PROJECT_KEY_PATTERN: a letter and up to nine more letters or digits.
const PROJECT_KEY_MAX = 10;

function lines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function CreateProject() {
  const t = useTranslations("work.projectForm");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const create = useCreateProject();
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<readonly StatusDraftRow[]>(defaultStatusDrafts);
  const [spaceNames, setSpaceNames] = useState("");
  const [taskTitles, setTaskTitles] = useState("");
  const keyValid = PROJECT_KEY_PATTERN.test(key);
  const statusesNamed = statuses.every((status) => status.name.trim() !== "");

  function submit() {
    const drafts = statuses.map((status) => ({
      name: status.name.trim(),
      category: status.category,
    }));
    create.mutate(
      {
        key,
        name: name.trim(),
        area: area ?? undefined,
        statuses: drafts,
        spaces: lines(spaceNames).map((spaceName) => ({ name: spaceName })),
        tasks: lines(taskTitles).map((title) => ({ title })),
      },
      {
        onSuccess: ({ project }) =>
          router.push(
            workHref(workBasePath(workspace.slug), { [WORK_PARAMS.project]: project.key }),
          ),
      },
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <FieldGrid>
        <FieldRow info={<InfoTip label={t("aboutKey")}>{t("keyHint")}</InfoTip>} label={t("key")}>
          <Input
            aria-label={t("key")}
            autoCapitalize="characters"
            autoFocus
            maxLength={PROJECT_KEY_MAX}
            onChange={(event) => setKey(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder={t("keyPlaceholder")}
            value={key}
          />
        </FieldRow>
        <FieldRow label={t("name")}>
          <Input
            aria-label={t("name")}
            maxLength={WORK_LIMITS.nameMax}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        </FieldRow>
      </FieldGrid>
      <FieldRow label={t("area")}>
        <AreaSelect onChange={setArea} value={area} />
      </FieldRow>
      <StatusDrafts onChange={setStatuses} statuses={statuses} />
      <FieldRow label={t("spaces")}>
        <Textarea
          aria-label={t("spaces")}
          onChange={(event) => setSpaceNames(event.target.value)}
          placeholder={t("spacesPlaceholder")}
          rows={3}
          value={spaceNames}
        />
      </FieldRow>
      <FieldRow label={t("tasks")}>
        <Textarea
          aria-label={t("tasks")}
          onChange={(event) => setTaskTitles(event.target.value)}
          placeholder={t("tasksPlaceholder")}
          rows={3}
          value={taskTitles}
        />
      </FieldRow>
      {create.isError ? <p className="text-destructive text-sm">{create.error.message}</p> : null}
      <div className="flex justify-end">
        <Button
          className={WORK_TONE.strong}
          disabled={!keyValid || name.trim() === "" || !statusesNamed || create.isPending}
          type="submit"
        >
          {t("create")}
        </Button>
      </div>
    </form>
  );
}

function EditProject({ project, onSaved }: { project: ProjectView; onSaved: () => void }) {
  const t = useTranslations("work.projectForm");
  const update = useUpdateProject();
  const [name, setName] = useState(project.name);
  const [area, setArea] = useState<string | null>(project.area?.id ?? null);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate({ project: project.key, name: name.trim(), area }, { onSuccess: onSaved });
      }}
    >
      <FieldRow label={t("name")}>
        <Input
          aria-label={t("name")}
          maxLength={WORK_LIMITS.nameMax}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
      </FieldRow>
      <FieldRow label={t("area")}>
        <AreaSelect onChange={setArea} value={area} />
      </FieldRow>
      {update.isError ? <p className="text-destructive text-sm">{update.error.message}</p> : null}
      <div className="flex justify-end">
        <Button
          className={WORK_TONE.strong}
          disabled={name.trim() === "" || update.isPending}
          type="submit"
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
