"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useDeleteTasks } from "@/features/work/hooks";
import { taskPath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export interface TaskActionsProps {
  readonly taskKey: string;
  readonly inOverlay: boolean;
  readonly onDeleted: () => void;
}

export function TaskActions({ taskKey, inOverlay, onDeleted }: TaskActionsProps) {
  const t = useTranslations("work.task");
  const common = useTranslations("work.common");
  const { workspace } = useWorkspace();
  const remove = useDeleteTasks();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap justify-between gap-2 pt-2">
      {inOverlay ? (
        <Button asChild size="sm" variant="ghost">
          <Link href={taskPath(workspace.slug, taskKey)}>
            <ExternalLink aria-hidden />
            {t("openPage")}
          </Link>
        </Button>
      ) : (
        <span />
      )}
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
          remove.mutate([taskKey], {
            onSuccess: () => {
              setConfirming(false);
              onDeleted();
            },
          })
        }
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        title={t("deleteTitle", { key: taskKey })}
        variant="destructive"
      />
    </div>
  );
}
