"use client";

import { useAppOpener } from "@/features/apps/app-opener";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { appEntryPath } from "@/lib/routes";

/** Where an app opens from home, built from its id: the app itself, else its row on Apps. */
export function useAppHref(app: string): string {
  const { workspace } = useWorkspace();
  const open = useAppOpener();
  return open(workspace.slug, app) ?? appEntryPath(workspace.slug, app);
}
