"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useArchivePage, useCreatePage, useSpaces } from "@/features/pages/hooks";
import type { TaskDetail, TaskRead } from "@/features/work/api";
import { useUpdateTasks } from "@/features/work/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { newPagePath, pagePath, workspacePath } from "@/lib/routes";
import { ChoiceSelect } from "./choice-select";
import { SectionTitle } from "./screen";
import { WORK_SURFACE } from "./tone";

type Body = NonNullable<TaskRead["body"]>;

/** The long description lives in a host Page, opened in the host's own editor. */
export function TaskBodyPage({ task, body }: { task: TaskDetail; body: Body | null }) {
  const t = useTranslations("work.body");
  const { workspace } = useWorkspace();
  const update = useUpdateTasks();
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("title")}</SectionTitle>
      {body === null ? (
        <CreateBody task={task} />
      ) : (
        <div className={cn("flex items-center gap-1 px-2", WORK_SURFACE.row)}>
          <Link
            className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-sm hover:underline"
            href={pagePath(workspace.slug, body.pageId)}
          >
            <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{body.title ?? t("untitled")}</span>
          </Link>
          <Button
            disabled={update.isPending}
            onClick={() => update.mutate({ keys: [task.key], patch: { bodyPage: null } })}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("detach")}
          </Button>
        </div>
      )}
    </section>
  );
}

function CreateBody({ task }: { task: TaskDetail }) {
  const t = useTranslations("work.body");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const spaces = useSpaces(workspace.id).data?.data ?? [];
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const space = spaces.find((item) => item.id === spaceId) ?? spaces[0] ?? null;
  const create = useCreatePage(workspace.id, space?.id ?? "");
  const update = useUpdateTasks();
  const archive = useArchivePage(workspace.id);
  const pending = create.isPending || update.isPending || archive.isPending;
  const error = create.error ?? update.error;

  function createBody() {
    if (space === null) return;
    create.mutate(
      { parentId: space.rootPageId, title: `${task.key} ${task.title}` },
      {
        onSuccess: (page) =>
          update.mutate(
            { keys: [task.key], patch: { bodyPage: page.id } },
            {
              onSuccess: () => router.push(newPagePath(workspace.slug, page.id)),
              onError: () => archive.mutate(page.id),
            },
          ),
      },
    );
  }

  if (spaces.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("noSpace")}{" "}
        <Link className="underline" href={workspacePath(workspace.slug, "pages")}>
          {t("openPages")}
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        {spaces.length > 1 ? (
          <ChoiceSelect
            choices={spaces.map((item) => ({ value: item.id, label: item.name }))}
            className="w-full sm:w-48"
            label={t("space")}
            onChange={setSpaceId}
            value={space?.id ?? null}
          />
        ) : null}
        <Button disabled={pending} onClick={createBody} type="button" variant="secondary">
          <FileText aria-hidden />
          {t("create")}
        </Button>
      </div>
      {error === null ? null : <p className="text-destructive text-xs">{error.message}</p>}
    </div>
  );
}
