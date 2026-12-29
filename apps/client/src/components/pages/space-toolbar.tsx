"use client";

import { Button } from "@anbase/components";
import { Pin, PinOff, Settings2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePins, useSpaces, useTogglePin } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { SpaceIcon } from "./space-icon";

/** The space's name with its pin, settings and trash; pinning is the member's own choice. */
export function SpaceToolbar({ spaceId }: { spaceId: string }) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const spaces = useSpaces(workspace.id);
  const pins = usePins(workspace.id);
  const toggle = useTogglePin(workspace.id);
  const settings = useOverlay(OVERLAY_PARAMS.spaceSettings);
  const trash = useOverlay(OVERLAY_PARAMS.trash);
  const space = spaces.data?.data.find((candidate) => candidate.id === spaceId);
  if (space === undefined) return null;
  const pinned = (pins.data?.data ?? []).some((pin) => pin.id === spaceId);
  const PinIcon = pinned ? PinOff : Pin;

  return (
    <div className="flex items-center gap-2">
      <SpaceIcon size="header" space={space} />
      <span className="min-w-0 flex-1 truncate font-semibold text-sm">{space.name}</span>
      <Button
        aria-label={t("pin", { space: space.name })}
        aria-pressed={pinned}
        className="size-7"
        disabled={toggle.isPending || pins.isPending}
        onClick={() => toggle.mutate({ spaceId, pinned: !pinned })}
        size="icon"
        type="button"
        variant="ghost"
      >
        <PinIcon aria-hidden />
      </Button>
      <Button
        aria-label={t("spaceSettings", { space: space.name })}
        className="size-7"
        onClick={() => settings.open(spaceId)}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Settings2 aria-hidden />
      </Button>
      <Button
        aria-label={t("trashTitle")}
        className="size-7"
        onClick={() => trash.open()}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  );
}
