"use client";

import { DialogTitle } from "@anbase/components";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { ALL_APPS, catalogItems } from "@/features/apps/catalog-filter";
import { useCatalog, useInstallations } from "@/features/apps/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { CatalogBrowse } from "./catalog-browse";
import { CatalogDetail } from "./catalog-detail";

export interface AddAppsBodyProps {
  /** The app whose details are open; an id not in the catalog shows the grid. */
  readonly selected: string | null;
  readonly onSelect: (app: string | null) => void;
}

function StateFrame({ children }: { children: ReactNode }) {
  const t = useTranslations("addApps");
  return (
    <>
      <DialogTitle className="sr-only">{t("title")}</DialogTitle>
      {children}
    </>
  );
}

export function AddAppsBody({ selected, onSelect }: AddAppsBodyProps) {
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const catalog = useCatalog();
  const installations = useInstallations(workspace.id);

  if (catalog.isPending || installations.isPending) {
    return (
      <StateFrame>
        <LoadingRegion label={states("loading")} />
      </StateFrame>
    );
  }
  if (catalog.isError || installations.isError) {
    const failed = catalog.isError ? catalog : installations;
    return (
      <StateFrame>
        <ErrorRegion error={failed.error} onRetry={() => failed.refetch()} />
      </StateFrame>
    );
  }

  const all = catalogItems(catalog.data.data, installations.data.data, ALL_APPS, "");
  const picked = all.find((item) => item.entry.app === selected);
  if (picked !== undefined) return <CatalogDetail item={picked} onBack={() => onSelect(null)} />;
  return (
    <CatalogBrowse
      entries={catalog.data.data}
      installations={installations.data.data}
      onSelect={onSelect}
    />
  );
}
