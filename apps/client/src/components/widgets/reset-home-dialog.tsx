"use client";

import { ConfirmDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useResetHome } from "@/features/home/widget-hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** Puts the member's home back to its default after they confirm; nothing else changes. */
export function ResetHomeDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("home.widgets");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const reset = useResetHome(workspace.id);
  return (
    <ConfirmDialog
      cancelLabel={common("cancel")}
      confirmLabel={t("reset")}
      description={t("resetDescription")}
      error={reset.error?.message ?? null}
      onConfirm={() => reset.mutate(undefined, { onSuccess: onClose })}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
      pending={reset.isPending}
      title={t("resetTitle")}
      variant="destructive"
    />
  );
}
