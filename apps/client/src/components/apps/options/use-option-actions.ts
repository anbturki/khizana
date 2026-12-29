"use client";

import { useState } from "react";
import type { AppOptionId } from "@/features/apps/app-options";
import { type LifecycleCommand, useAppLifecycle, useSetMemberChoice } from "@/features/apps/hooks";
import { HOME_CHOICES } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

const LIFECYCLE_BY_OPTION = {
  turn_off: "disable",
  turn_on: "enable",
} as const satisfies Partial<Record<AppOptionId, LifecycleCommand>>;

const UNINSTALL: LifecycleCommand = "uninstall";

/** What each option does when chosen; Uninstall only asks, through the confirm dialog. */
export function useOptionActions(app: string) {
  const { workspace } = useWorkspace();
  const lifecycle = useAppLifecycle(workspace.id);
  const setChoice = useSetMemberChoice(workspace.id);
  const review = useOverlay(OVERLAY_PARAMS.review);
  const deleteData = useOverlay(OVERLAY_PARAMS.deleteData);
  const [confirmingUninstall, setConfirmingUninstall] = useState(false);

  function choose(id: AppOptionId) {
    switch (id) {
      case "hide":
        return setChoice.mutate({ app, choice: HOME_CHOICES.hide });
      case "show":
        return setChoice.mutate({ app, choice: HOME_CHOICES.show });
      case "permissions":
        return review.open(app);
      case "turn_off":
      case "turn_on":
        return lifecycle.mutate({ app, command: LIFECYCLE_BY_OPTION[id] });
      case "uninstall":
        return setConfirmingUninstall(true);
      case "delete_data":
        return deleteData.open(app);
    }
  }

  function uninstall() {
    lifecycle.mutate(
      { app, command: UNINSTALL },
      { onSuccess: () => setConfirmingUninstall(false) },
    );
  }

  const error = lifecycle.error ?? setChoice.error;
  return {
    choose,
    uninstall,
    confirmingUninstall,
    setConfirmingUninstall,
    pending: lifecycle.isPending || setChoice.isPending,
    error: error?.message ?? null,
    uninstallError: lifecycle.error?.message ?? null,
  };
}
