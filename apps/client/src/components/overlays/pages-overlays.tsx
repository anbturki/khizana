"use client";

import { NewSpaceDialog } from "@/components/pages/new-space-dialog";
import { SpaceSettingsDialog } from "@/components/pages/space-settings-dialog";
import { TrashDialog } from "@/components/pages/trash-dialog";
import { useSpaces } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen, OVERLAY_PARAMS, readIdParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

/** ?trash */
export function TrashOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.trash);
  if (!isOverlayOpen(overlay.params, OVERLAY_PARAMS.trash)) return null;
  return <TrashDialog onClose={overlay.close} />;
}

function SpaceSettings({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const { workspace } = useWorkspace();
  const spaces = useSpaces(workspace.id);
  const space = spaces.data?.data.find((candidate) => candidate.id === spaceId);
  if (space === undefined) return null;
  return <SpaceSettingsDialog onClose={onClose} space={space} />;
}

/** ?space-settings=<spaceId>; an unknown or malformed id opens nothing. */
export function SpaceSettingsOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.spaceSettings);
  const spaceId = readIdParam(overlay.params, OVERLAY_PARAMS.spaceSettings);
  if (spaceId === null) return null;
  return <SpaceSettings onClose={overlay.close} spaceId={spaceId} />;
}

/** ?new-space */
export function NewSpaceOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.newSpace);
  if (!isOverlayOpen(overlay.params, OVERLAY_PARAMS.newSpace)) return null;
  return <NewSpaceDialog onClose={overlay.close} />;
}
