"use client";

import {
  Button,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "@anbase/components";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { PageTreeItem } from "@/features/pages/api";
import { useRestorePage, useTrash } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";

function TrashRow({ page }: { page: PageTreeItem }) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const router = useRouter();
  const { workspace } = useWorkspace();
  const restore = useRestorePage(workspace.id);
  const title = page.title === "" ? t("untitled") : page.title;
  const archivedAt = page.archivedAt === null ? null : new Date(page.archivedAt);

  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-sm">{title}</span>
        {archivedAt === null ? null : (
          <span className="text-muted-foreground text-xs">
            {t("archivedOn", { date: format.dateTime(archivedAt, { dateStyle: "medium" }) })}
          </span>
        )}
      </span>
      <Button
        aria-label={t("restoreTitled", { title })}
        disabled={restore.isPending}
        onClick={() =>
          restore.mutate(page.id, {
            onSuccess: (restored) => router.push(pagePath(workspace.slug, restored.id)),
          })
        }
        size="sm"
        type="button"
        variant="outline"
      >
        <ArchiveRestore aria-hidden />
        {t("restore")}
      </Button>
      {restore.error === null ? null : (
        <span className="text-destructive text-xs" role="alert">
          {restore.error.message}
        </span>
      )}
    </li>
  );
}

function TrashBody() {
  const t = useTranslations("pages");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const trash = useTrash(workspace.id);

  if (trash.isPending) return <LoadingRegion label={states("loading")} />;
  if (trash.isError) return <ErrorRegion error={trash.error} onRetry={() => trash.refetch()} />;
  if (trash.data.data.length === 0) {
    return (
      <EmptyRegion description={t("trashEmptyDescription")} icon={Trash2} title={t("trashEmpty")} />
    );
  }
  return (
    <ul className="flex flex-col gap-1">
      {trash.data.data.map((page) => (
        <TrashRow key={page.id} page={page} />
      ))}
    </ul>
  );
}

/** Pages sent to the trash, each restorable with everything that went with it. */
export function TrashDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("pages");
  function onOpenChange(open: boolean) {
    if (!open) onClose();
  }
  return (
    <DialogRoot onOpenChange={onOpenChange} open>
      <DialogContent className="flex max-h-[80%] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("trashTitle")}</DialogTitle>
          <DialogDescription>{t("trashDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          <TrashBody />
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
