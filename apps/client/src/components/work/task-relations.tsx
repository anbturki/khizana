"use client";

import { Button, Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import {
  TASK_LINK_KIND,
  TASK_LINK_KINDS,
  type TaskLinkKind,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { TaskDetail, TaskPatch, TaskRead } from "@/features/work/api";
import { useCreateTasks, useLinkTasks, useUnlinkTasks } from "@/features/work/hooks";
import { WORK_PARAMS } from "@/features/work/params";
import { useOverlay } from "@/lib/use-overlay";
import { ChoiceSelect } from "./choice-select";
import { SectionTitle } from "./screen";
import { TaskPicker } from "./task-picker";
import { WORK_SURFACE } from "./tone";

type Links = NonNullable<TaskRead["links"]>;
type Subtask = NonNullable<TaskRead["subtasks"]>[number];

function KeyButton({ taskKey, title }: { taskKey: string; title?: string }) {
  const task = useOverlay(WORK_PARAMS.task);
  return (
    <button
      className={cn(
        "flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left text-sm",
        FOCUS_RING,
      )}
      onClick={() => task.swapTo(WORK_PARAMS.task, taskKey)}
      type="button"
    >
      <span className="font-mono text-muted-foreground text-xs">{taskKey}</span>
      {title === undefined ? null : <span className="truncate">{title}</span>}
    </button>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button aria-label={label} onClick={onClick} size="icon" type="button" variant="ghost">
      <X aria-hidden />
    </Button>
  );
}

export function TaskParent({ task, save }: { task: TaskDetail; save: (patch: TaskPatch) => void }) {
  const t = useTranslations("work.relations");
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("parent")}</SectionTitle>
      {task.parent === null ? (
        <TaskPicker
          exclude={[task.key]}
          label={t("pickParent")}
          onPick={(parent) => save({ parent })}
        />
      ) : (
        <div className={cn("flex items-center gap-1 px-2", WORK_SURFACE.row)}>
          <KeyButton taskKey={task.parent} />
          <RemoveButton label={t("clearParent")} onClick={() => save({ parent: null })} />
        </div>
      )}
    </section>
  );
}

export function TaskSubtasks({
  task,
  subtasks,
}: {
  task: TaskDetail;
  subtasks: readonly Subtask[];
}) {
  const t = useTranslations("work.relations");
  const create = useCreateTasks();
  const [title, setTitle] = useState("");

  function add() {
    const trimmed = title.trim();
    if (trimmed === "") return;
    create.mutate([{ project: task.project, title: trimmed, parent: task.key }], {
      onSuccess: () => setTitle(""),
    });
  }

  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("subtasks")}</SectionTitle>
      <ul className="flex flex-col gap-1">
        {subtasks.map((subtask) => (
          <li className={cn("flex items-center gap-2 px-2", WORK_SURFACE.row)} key={subtask.key}>
            <KeyButton taskKey={subtask.key} title={subtask.title} />
            <span className="shrink-0 text-muted-foreground text-xs">{subtask.status}</span>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <Input
          aria-label={t("newSubtask")}
          className="min-w-0 flex-1"
          maxLength={WORK_LIMITS.titleMax}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("newSubtask")}
          value={title}
        />
        <Button
          disabled={title.trim() === "" || create.isPending}
          type="submit"
          variant="secondary"
        >
          {t("add")}
        </Button>
      </form>
    </section>
  );
}

const LINK_GROUP = {
  blockedBy: "blockedBy",
  blocks: "blocks",
  relates: "relates",
} as const satisfies { [K in keyof Links]: K };
type LinkGroup = keyof Links;
const LINK_GROUPS: readonly LinkGroup[] = Object.values(LINK_GROUP);

/** The link a row of `group` stands for, seen from this task; "blocks" is the target's blocked-by. */
function linkOf(group: LinkGroup, taskKey: string, other: string) {
  switch (group) {
    case LINK_GROUP.blockedBy:
      return { key: taskKey, kind: TASK_LINK_KIND.blockedBy, target: other };
    case LINK_GROUP.blocks:
      return { key: other, kind: TASK_LINK_KIND.blockedBy, target: taskKey };
    case LINK_GROUP.relates:
      return { key: taskKey, kind: TASK_LINK_KIND.relates, target: other };
  }
}

export function TaskLinks({ taskKey, links }: { taskKey: string; links: Links | null }) {
  const t = useTranslations("work.relations");
  const link = useLinkTasks();
  const unlink = useUnlinkTasks();
  const [kind, setKind] = useState<TaskLinkKind>(TASK_LINK_KINDS[0]);
  const linked = LINK_GROUPS.flatMap((group) => links?.[group] ?? []);
  const error = link.error ?? unlink.error;
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("links")}</SectionTitle>
      {LINK_GROUPS.map((group) =>
        (links?.[group] ?? []).length === 0 ? null : (
          <div className="flex flex-col gap-1" key={group}>
            <span className="text-muted-foreground text-xs">{t(`group.${group}`)}</span>
            <ul className="flex flex-col gap-1">
              {(links?.[group] ?? []).map((other) => (
                <li className={cn("flex items-center gap-1 px-2", WORK_SURFACE.row)} key={other}>
                  <KeyButton taskKey={other} />
                  <RemoveButton
                    label={t("unlink", { key: other })}
                    onClick={() => unlink.mutate(linkOf(group, taskKey, other))}
                  />
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
      <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-start gap-1.5">
        <ChoiceSelect
          choices={TASK_LINK_KINDS.map((item) => ({ value: item, label: t(`kind.${item}`) }))}
          label={t("kindLabel")}
          onChange={(value) => setKind(TASK_LINK_KINDS.find((item) => item === value) ?? kind)}
          value={kind}
        />
        <TaskPicker
          exclude={[taskKey, ...linked]}
          label={t("pickLink")}
          onPick={(target) => link.mutate({ key: taskKey, kind, target })}
        />
      </div>
      {error === null ? null : <p className="text-destructive text-xs">{error.message}</p>}
    </section>
  );
}
