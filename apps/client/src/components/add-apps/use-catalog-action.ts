"use client";

import { useState } from "react";
import { useAppOpener } from "@/features/apps/app-opener";
import { CATALOG_STATES, type CatalogItem } from "@/features/apps/catalog-filter";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

export const CATALOG_ACTIONS = { open: "open", review: "review", add: "add" } as const;
export type CatalogAction = (typeof CATALOG_ACTIONS)[keyof typeof CATALOG_ACTIONS];

export type CatalogActionTarget =
  | { readonly kind: CatalogAction; readonly href: string }
  | { readonly kind: CatalogAction; readonly run: () => void };

/** The one thing a card offers: Open an installed app, Review one waiting for access, Add one. */
export function useCatalogAction(item: CatalogItem) {
  const { workspace } = useWorkspace();
  const open = useAppOpener();
  const review = useOverlay(OVERLAY_PARAMS.review);
  const [installing, setInstalling] = useState(false);
  const canManage = canManageApps(workspace.role);
  const app = item.entry.app;
  const openHref = open(workspace.slug, app);

  function action(): CatalogActionTarget | null {
    if (item.state === CATALOG_STATES.installed) {
      return openHref === null ? null : { kind: CATALOG_ACTIONS.open, href: openHref };
    }
    if (!canManage) return null;
    if (item.state === CATALOG_STATES.needsAccess) {
      return { kind: CATALOG_ACTIONS.review, run: () => review.open(app) };
    }
    return { kind: CATALOG_ACTIONS.add, run: () => setInstalling(true) };
  }

  return { action: action(), installing, setInstalling };
}
