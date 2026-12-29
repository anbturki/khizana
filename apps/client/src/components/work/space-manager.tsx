"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { WORK_APP_ID, WORK_PERMISSION } from "@khizana/mini-app-work";
import { Folder, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useChangePermissions, useInstallations } from "@/features/apps/hooks";
import type { ProjectView } from "@/features/work/api";
import { useAddProjectSpace, useRemoveProjectSpace } from "@/features/work/hooks";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";
import { InlineName } from "./inline-name";
import { SectionTitle } from "./screen";

function PagesAccessPrompt() {
  const t = useTranslations("work.spaces");
  const { workspace } = useWorkspace();
  const change = useChangePermissions(workspace.id);
  if (!canManageApps(workspace.role))
    return <p className="text-muted-foreground text-xs">{t("needsOwner")}</p>;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p className="text-muted-foreground text-xs">{t("needsAccess")}</p>
      <Button
        disabled={change.isPending}
        onClick={() =>
          change.mutate({ app: WORK_APP_ID, grant: [WORK_PERMISSION.spacesWrite], revoke: [] })
        }
        size="sm"
        type="button"
      >
        {t("allow")}
      </Button>
    </div>
  );
}

export function SpaceManager({ project }: { project: ProjectView }) {
  const t = useTranslations("work.spaces");
  const common = useTranslations("work.common");
  const { workspace } = useWorkspace();
  const add = useAddProjectSpace();
  const remove = useRemoveProjectSpace();
  const installations = useInstallations(workspace.id);
  const granted = installations.data?.data.find(
    (one) => one.app === WORK_APP_ID,
  )?.grantedPermissions;
  const hasAccess = granted?.includes(WORK_PERMISSION.spacesWrite) ?? true;
  const [removing, setRemoving] = useState<string | null>(null);
  const target = project.spaces.find((space) => space.id === removing);
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("title")}</SectionTitle>
      {project.spaces.length === 0 ? (
        <p className="text-muted-foreground text-xs">{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {project.spaces.map((space) => (
            <li className="flex items-center gap-2 text-sm" key={space.id}>
              <Folder aria-hidden className="size-4 text-muted-foreground" />
              <Link
                className="flex-1 truncate hover:underline"
                href={pagePath(workspace.slug, space.rootPageId)}
              >
                {space.name}
              </Link>
              <button
                aria-label={t("remove")}
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setRemoving(space.id)}
                type="button"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasAccess ? (
        <InlineName
          label={t("new")}
          onSubmit={(name) => add.mutate({ project: project.key, name })}
          pending={add.isPending}
          submitLabel={t("add")}
        />
      ) : (
        <PagesAccessPrompt />
      )}
      {add.error === null ? null : <p className="text-destructive text-xs">{add.error.message}</p>}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("remove")}
        description={t("removeText")}
        error={remove.error?.message ?? null}
        onConfirm={() => {
          if (target === undefined) return;
          remove.mutate(
            { project: project.key, space: target.id },
            { onSuccess: () => setRemoving(null) },
          );
        }}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        open={target !== undefined}
        pending={remove.isPending}
        title={t("removeTitle", { name: target?.name ?? "" })}
        variant="destructive"
      />
    </section>
  );
}
