"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useLeaveWorkspace } from "@/features/workspaces/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { HOME_PATH } from "@/lib/routes";

export function LeaveWorkspace() {
  const t = useTranslations("members");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const leave = useLeaveWorkspace(workspace.id);
  const [confirming, setConfirming] = useState(false);

  const handleConfirm = () =>
    leave.mutate(undefined, { onSuccess: () => window.location.assign(HOME_PATH) });

  return (
    <>
      <Button
        className="self-start"
        onClick={() => setConfirming(true)}
        size="sm"
        type="button"
        variant="outline"
      >
        <LogOut aria-hidden />
        {t("leave")}
      </Button>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("leave")}
        description={t("leaveDescription")}
        error={leave.error?.message ?? null}
        onConfirm={handleConfirm}
        onOpenChange={setConfirming}
        open={confirming}
        pending={leave.isPending}
        pendingLabel={t("leaving")}
        title={t("leaveTitle", { name: workspace.name })}
        variant="destructive"
      />
    </>
  );
}
