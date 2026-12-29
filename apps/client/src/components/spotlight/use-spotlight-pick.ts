"use client";

import { PAGE_RESOURCE_KIND, PLATFORM_APP, parseRef } from "@khizana/shared/host";
import { useRouter } from "next/navigation";
import { useAppOpener } from "@/features/apps/app-opener";
import type { SpotlightOption } from "@/features/search/spotlight";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { appEntryPath, pagePath } from "@/lib/routes";
import type { Overlay } from "@/lib/use-overlay";

/** The page id when a hit is one of the host's own pages rather than an app's item. */
function hostedPageId(uri: string): string | null {
  const ref = parseRef(uri);
  const isPage = ref?.app === PLATFORM_APP && ref.kind === PAGE_RESOURCE_KIND;
  return isPage ? ref.id : null;
}

/** What choosing a result does: an app opens, or shows its details; an item or a place navigates. */
export function useSpotlightPick(
  overlay: Overlay,
  remember: (text: string) => void,
  changeText: (text: string) => void,
) {
  const router = useRouter();
  const open = useAppOpener();
  const { workspace } = useWorkspace();

  return function pick(option: SpotlightOption, text: string) {
    switch (option.group) {
      case "recent":
        return changeText(option.text);
      case "apps": {
        remember(text);
        const href = open(workspace.slug, option.app.app);
        if (href === null) return overlay.swapTo(OVERLAY_PARAMS.addApps, option.app.app);
        return router.push(href);
      }
      case "items": {
        remember(text);
        const pageId = hostedPageId(option.hit.uri);
        if (pageId !== null) return router.push(pagePath(workspace.slug, pageId));
        const href = open(workspace.slug, option.hit.app);
        return router.push(href ?? appEntryPath(workspace.slug, option.hit.app));
      }
      case "goto":
        remember(text);
        return router.push(option.destination.href);
    }
  };
}
