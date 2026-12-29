"use client";

import { Alert, AlertDescription } from "@anbase/components";
import { Boxes, LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import { AddAppsButton } from "@/components/add-apps/add-apps-button";
import { PageFrame } from "@/components/layout/page-frame";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { useCatalog, useInstallations } from "@/features/apps/hooks";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { AppRow } from "./app-row";

interface AppListProps {
  readonly entries: readonly CatalogEntry[];
  readonly installations: readonly Installation[];
  readonly canManage: boolean;
}

function AppList({ entries, installations, canManage }: AppListProps) {
  const byApp = new Map(installations.map((installation) => [installation.app, installation]));
  return (
    <ul className="flex flex-col gap-2.5">
      {entries.map((entry) => (
        <AppRow
          canManage={canManage}
          entry={entry}
          installation={byApp.get(entry.app)}
          key={entry.app}
        />
      ))}
    </ul>
  );
}

function AppLibraryBody() {
  const t = useTranslations("apps");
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

  const entries = catalog.data.data;
  if (!entries.length) {
    return <EmptyRegion description={t("emptyDescription")} icon={Boxes} title={t("emptyTitle")} />;
  }
  return (
    <>
      {canManage ? null : (
        <Alert>
          <AlertDescription>{t("ownerOnly")}</AlertDescription>
        </Alert>
      )}
      <AppList canManage={canManage} entries={entries} installations={installations.data.data} />
    </>
  );
}

export function AppLibrary() {
  const t = useTranslations("apps");
  const { workspace } = useWorkspace();
  return (
    <PageFrame
      actions={<AddAppsButton />}
      description={t("description", { workspace: workspace.name })}
      icon={LayoutGrid}
      title={t("title")}
    >
      <AppLibraryBody />
    </PageFrame>
  );
}
