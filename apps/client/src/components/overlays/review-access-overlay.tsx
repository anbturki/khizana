"use client";

import { ReviewAccessDialog } from "@/components/apps/review-access-dialog";
import { useCatalog, useInstallations } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS, readAppParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

/** ?review=<app> for an installed app; any other value, or an app not installed, opens nothing. */
export function ReviewAccessOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.review);
  const { workspace } = useWorkspace();
  const catalog = useCatalog();
  const installations = useInstallations(workspace.id);
  const app = readAppParam(overlay.params, OVERLAY_PARAMS.review);
  if (app === null) return null;
  const entry = catalog.data?.data.find((item) => item.app === app);
  const installation = installations.data?.data.find((item) => item.app === app);
  if (entry === undefined || !isInstalled(installation)) return null;
  return (
    <ReviewAccessDialog
      entry={entry}
      installation={installation}
      onOpenChange={(open) => open || overlay.close()}
      open
    />
  );
}
