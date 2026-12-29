"use client";

import { DialogDescription, DialogTitle } from "@anbase/components";
import { Boxes } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import {
  ALL_APPS,
  type CatalogFilter,
  type CatalogItem,
  catalogItems,
} from "@/features/apps/catalog-filter";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { CatalogCard } from "./catalog-card";
import { DialogCloseButton } from "./dialog-close-button";
import { FilterSegments } from "./filter-segments";
import { SearchAppsField } from "./search-apps-field";

export interface CatalogBrowseProps {
  readonly entries: readonly CatalogEntry[];
  readonly installations: readonly Installation[];
  readonly onSelect: (app: string) => void;
}

function CardGrid({
  items,
  onSelect,
}: {
  items: readonly CatalogItem[];
  onSelect: (app: string) => void;
}) {
  return (
    <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2 overflow-y-auto px-4 pt-3 pb-4 md:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] md:gap-3 md:px-5 md:pt-1 md:pb-6">
      {items.map((item) => (
        <CatalogCard item={item} key={item.entry.app} onSelect={onSelect} />
      ))}
    </ul>
  );
}

/** Header, search and filter, the card grid, and a count; the grid alone scrolls. */
export function CatalogBrowse({ entries, installations, onSelect }: CatalogBrowseProps) {
  const t = useTranslations("addApps");
  const { workspace } = useWorkspace();
  const [filter, setFilter] = useState<CatalogFilter>(ALL_APPS);
  const [text, setText] = useState("");
  const items = catalogItems(entries, installations, filter, text);

  return (
    <>
      <div className="flex flex-col gap-3 border-divider border-b px-5 pb-3.5 md:gap-0 md:border-b-0 md:px-0 md:pb-0">
        <div className="flex items-start gap-4 md:border-divider md:border-b md:px-7 md:pt-6 md:pb-4.5">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <DialogTitle className="font-bold text-[1.375rem] tracking-tight md:text-2xl">
              {t("title")}
            </DialogTitle>
            <DialogDescription className="hidden text-muted-foreground text-sm md:block">
              {t("description", { workspace: workspace.name })}
            </DialogDescription>
          </div>
          <DialogCloseButton />
        </div>
        <div className="flex flex-wrap items-center gap-3 md:px-5 md:py-3">
          <SearchAppsField onChange={setText} value={text} />
          <div className="hidden md:flex">
            <FilterSegments onChange={setFilter} value={filter} />
          </div>
        </div>
      </div>
      {items.length ? (
        <CardGrid items={items} onSelect={onSelect} />
      ) : (
        <EmptyRegion description={t("noMatchDescription")} icon={Boxes} title={t("noMatch")} />
      )}
      <p className="hidden items-center justify-between gap-3 border-divider border-t px-5 py-2 text-xs text-muted-foreground md:flex">
        <span>{t("count", { count: items.length })}</span>
        <span>{t("footerHint")}</span>
      </p>
    </>
  );
}
