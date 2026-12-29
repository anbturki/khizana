"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCatalog, useInstallations } from "@/features/apps/hooks";
import { launcherApps } from "@/features/apps/status";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { AppLauncherGrid } from "./app-launcher-grid";

function AppLauncherBody() {
  const t = useTranslations("home");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const catalog = useCatalog();
  const installations = useInstallations(workspace.id);
  const canManage = canManageApps(workspace.role);

  if (catalog.isPending || installations.isPending) {
    return <LoadingRegion label={states("loading")} />;
  }
  if (catalog.isError) {
    return <ErrorRegion error={catalog.error} onRetry={() => catalog.refetch()} />;
  }
  if (installations.isError) {
    return <ErrorRegion error={installations.error} onRetry={() => installations.refetch()} />;
  }

  const apps = launcherApps(catalog.data.data, installations.data.data, canManage);
  return (
    <>
      {apps.length ? null : <p className="text-muted-foreground text-sm">{t("noApps")}</p>}
      <AppLauncherGrid apps={apps} canManage={canManage} installations={installations.data.data} />
    </>
  );
}

export function AppLauncher() {
  const t = useTranslations("home");
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 md:gap-5">
      <h2 className="font-bold text-base md:text-lg" id={headingId}>
        {t("yourApps")}
      </h2>
      <AppLauncherBody />
    </section>
  );
}
