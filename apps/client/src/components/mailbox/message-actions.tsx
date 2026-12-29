"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { canManageMailbox } from "@/features/mailbox/agents";
import { useDeleteMessage } from "@/features/mailbox/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** Owners only: the server refuses anyone else from the web app. */
export function MessageActions({
  messageId,
  onDeleted,
}: {
  messageId: string;
  onDeleted: () => void;
}) {
  const t = useTranslations("mailbox.message");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const remove = useDeleteMessage();
  const [confirming, setConfirming] = useState(false);
  if (!canManageMailbox(workspace.role)) return null;
  return (
    <div className="flex justify-end">
      <Button onClick={() => setConfirming(true)} size="sm" type="button" variant="ghost">
        {t("delete")}
      </Button>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("delete")}
        description={t("deleteText")}
        error={remove.isError ? remove.error.message : null}
        onConfirm={() => remove.mutate(messageId, { onSuccess: onDeleted })}
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        pendingLabel={t("deleting")}
        title={t("deleteTitle")}
        variant="destructive"
      />
    </div>
  );
}
