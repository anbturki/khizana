"use client";

import { DeleteDataDialog } from "@/components/apps/delete-data-dialog";
import { useInstallations } from "@/features/apps/hooks";
import { isInstalled, NOT_INSTALLED } from "@/features/apps/status";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS, readAppParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

/** ?delete-data=<app> for an owner; an app whose data is already going or gone opens nothing. */
export function DeleteDataOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.deleteData);
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const app = readAppParam(overlay.params, OVERLAY_PARAMS.deleteData);
  if (app === null || !canManageApps(workspace.role)) return null;
  const installation = installations.data?.data.find((item) => item.app === app);
  if (installation === undefined) return null;
  const deletable = isInstalled(installation) || installation.status === NOT_INSTALLED;
  if (!deletable) return null;
  return <DeleteDataDialog installation={installation} onClose={overlay.close} />;
}
