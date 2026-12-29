"use client";

import { Button, Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import { STATUS_CATEGORY, type StatusCategory, WORK_LIMITS } from "@khizana/shared/work";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { MilestoneView, ProjectView } from "@/features/work/api";
import { useCreateMilestone, useMilestones } from "@/features/work/hooks";
import { milestonePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { SectionTitle } from "./screen";
import { DueDate } from "./task-marks";
import { WORK_SURFACE } from "./tone";

/** A finished milestone reads like a done task, so its date stops warning. */
export function milestoneCategory(milestone: MilestoneView): StatusCategory {
  return milestone.completed ? STATUS_CATEGORY.done : STATUS_CATEGORY.todo;
}

export function MilestoneProgress({ milestone }: { milestone: MilestoneView }) {
  const t = useTranslations("work.milestones");
  const share = milestone.total === 0 ? 0 : milestone.done / milestone.total;
  return (
    <span className="flex items-center gap-2">
      <span
        aria-label={t("progress", { done: milestone.done, total: milestone.total })}
        className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"
        role="img"
      >
        <span
          className="block h-full rounded-full bg-ink-indigo"
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">
        {milestone.done}/{milestone.total}
      </span>
    </span>
  );
}

export function MilestoneManager({ project }: { project: ProjectView }) {
  const t = useTranslations("work.milestones");
  const { workspace } = useWorkspace();
  const milestones = useMilestones(project.key).data?.milestones ?? [];
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("title")}</SectionTitle>
      {milestones.length === 0 ? (
        <p className="text-muted-foreground text-xs">{t("none")}</p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {milestones.map((milestone) => (
          <li key={milestone.id}>
            <Link
              className={cn(
                "flex min-h-10 items-center gap-2 px-2.5 text-sm hover:bg-muted/60",
                WORK_SURFACE.row,
                FOCUS_RING,
              )}
              href={milestonePath(workspace.slug, milestone.id)}
            >
              <span className="min-w-0 flex-1 truncate">{milestone.name}</span>
              <DueDate category={milestoneCategory(milestone)} due={milestone.due} />
              <MilestoneProgress milestone={milestone} />
            </Link>
          </li>
        ))}
      </ul>
      <NewMilestone projectKey={project.key} />
    </section>
  );
}

function NewMilestone({ projectKey }: { projectKey: string }) {
  const t = useTranslations("work.milestones");
  const create = useCreateMilestone();
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)_minmax(0,9rem)_auto] gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate(
          { project: projectKey, name: name.trim(), due: due === "" ? undefined : due },
          {
            onSuccess: () => {
              setName("");
              setDue("");
            },
          },
        );
      }}
    >
      <Input
        aria-label={t("name")}
        maxLength={WORK_LIMITS.nameMax}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("name")}
        value={name}
      />
      <Input
        aria-label={t("due")}
        onChange={(event) => setDue(event.target.value)}
        type="date"
        value={due}
      />
      <Button disabled={name.trim() === "" || create.isPending} type="submit" variant="secondary">
        {t("add")}
      </Button>
      {create.isError ? (
        <p className="col-span-3 text-destructive text-xs">{create.error.message}</p>
      ) : null}
    </form>
  );
}
