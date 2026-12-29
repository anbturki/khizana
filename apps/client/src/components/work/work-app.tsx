"use client";

import { Button } from "@anbase/components";
import { WORK_APP_ID } from "@khizana/mini-app-work";
import { useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { useInstallations } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { readScreen, WORK_SCREEN, type WorkScreen } from "@/features/work/params";
import { WORK_SEGMENT } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { WorkNav } from "./work-nav";
import { WorkOverlays } from "./work-overlays";

function NotInstalled() {
  const t = useTranslations("work.notInstalled");
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  return (
    <EmptyRegion
      action={
        <Button onClick={() => addApps.open(WORK_APP_ID)} type="button">
          {t("action")}
        </Button>
      }
      description={t("text")}
      title={t("title")}
    />
  );
}

export function WorkApp({ children }: { children: ReactNode }) {
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const installed = installations.data?.data.some(
    (item) => item.app === WORK_APP_ID && isInstalled(item),
  );
  if (installations.data !== undefined && installed !== true) return <NotInstalled />;
  return <InstalledWork>{children}</InstalledWork>;
}

/** The menu entry a segment under Work belongs to; the home segment follows the ?screen choice. */
function currentScreen(segment: string | null, screen: WorkScreen): WorkScreen {
  if (segment === WORK_SEGMENT.tasks) return WORK_SCREEN.tasks;
  if (segment === WORK_SEGMENT.projects || segment === WORK_SEGMENT.milestones) {
    return WORK_SCREEN.projects;
  }
  return screen;
}

function InstalledWork({ children }: { children: ReactNode }) {
  const screen = readScreen(useSearchParams());
  const segment = useSelectedLayoutSegment();
  return (
    <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
      <WorkNav screen={currentScreen(segment, screen)} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      <WorkOverlays />
    </div>
  );
}
