"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { Trash2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Space } from "@/features/pages/api";
import { useDeleteSpace, usePageTree } from "@/features/pages/hooks";
import { canEdit } from "@/features/pages/roles";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath, workspacePath } from "@/lib/routes";

export interface DeleteSpaceButtonProps {
  readonly space: Space;
  readonly onDeleted: () => void;
}

/** Moves the space and all its pages to the trash after a confirm; leaves the space if open in it. */
export function DeleteSpaceButton({ space, onDeleted }: DeleteSpaceButtonProps) {
  const t = useTranslations("pages.deleteSpace");
  const common = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const { workspace } = useWorkspace();
  const tree = usePageTree(workspace.id, space.id);
  const remove = useDeleteSpace(workspace.id);
  const [confirming, setConfirming] = useState(false);
  if (!canEdit(workspace.role)) return null;
  const isInside = (tree.data?.data ?? []).some(
    (page) => pathname === pagePath(workspace.slug, page.id),
  );

  function confirm() {
    remove.mutate(space.id, {
      onSuccess: () => {
        setConfirming(false);
        if (isInside) router.push(workspacePath(workspace.slug, "pages"));
        else onDeleted();
      },
    });
  }

  return (
    <>
      <Button
        className="justify-self-start text-destructive"
        onClick={() => setConfirming(true)}
        size="sm"
        type="button"
        variant="ghost"
      >
        <Trash2 aria-hidden />
        {t("action")}
      </Button>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("confirm")}
        description={t("description", { space: space.name })}
        error={remove.error?.message ?? null}
        onConfirm={confirm}
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        pendingLabel={t("deleting")}
        title={t("title", { space: space.name })}
        variant="destructive"
      />
    </>
  );
}
