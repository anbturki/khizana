"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { appPagePath } from "@/lib/routes";
import type { Installation } from "./api";
import { useAppOpener } from "./app-opener";
import { openInNewTab, openInNewWindow } from "./app-sheet";

export const OPEN_APP_ACTIONS = ["sheet", "page", "new_tab", "new_window"] as const;
export type OpenAppActionId = (typeof OPEN_APP_ACTIONS)[number];

export interface OpenAppAction {
  readonly id: OpenAppActionId;
  readonly label: string;
  readonly run: () => void;
}

/** Whether the host runs this app itself, so it can open in the sheet. */
export function useOpensInHost(installation: Installation): boolean {
  const { workspace } = useWorkspace();
  const open = useAppOpener();
  return installation.accessible && open(workspace.slug, installation.app) !== null;
}

/** The ways to open an app, shared by the tile's right-click menu and its options button. */
export function useOpenAppActions(app: string): readonly OpenAppAction[] {
  const t = useTranslations("appSheet");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const href = appPagePath(workspace.slug, app);
  return [
    { id: "sheet", label: t("openSheet"), run: () => router.push(href) },
    { id: "page", label: t("openPage"), run: () => window.location.assign(href) },
    { id: "new_tab", label: t("openNewTab"), run: () => openInNewTab(href) },
    { id: "new_window", label: t("openNewWindow"), run: () => openInNewWindow(href) },
  ];
}
