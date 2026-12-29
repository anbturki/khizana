"use client";

import { Button } from "@anbase/components";
import { GYM_APP_ID } from "@khizana/mini-app-gym";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { useInstallations } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { readView } from "@/features/gym/params";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { GymNav } from "./gym-nav";
import { GymOverlays } from "./gym-overlays";
import { GymScreen } from "./gym-screen";

function NotInstalled() {
  const t = useTranslations("gym.notInstalled");
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  return (
    <EmptyRegion
      action={
        <Button onClick={() => addApps.open(GYM_APP_ID)} type="button">
          {t("action")}
        </Button>
      }
      description={t("text")}
      title={t("title")}
    />
  );
}

export function GymApp() {
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const installed = installations.data?.data.some(
    (item) => item.app === GYM_APP_ID && isInstalled(item),
  );
  if (installations.data !== undefined && installed !== true) return <NotInstalled />;
  return <InstalledGym />;
}

function InstalledGym() {
  const base = usePathname();
  const view = readView(useSearchParams());
  return (
    <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
      <GymNav base={base} view={view} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <GymScreen base={base} view={view} />
      </div>
      <GymOverlays />
    </div>
  );
}
