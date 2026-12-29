"use client";

import { Button } from "@anbase/components";
import { useTranslations } from "next-intl";
import { CatalogActionButton } from "@/components/add-apps/catalog-action-button";
import { useCatalogAction } from "@/components/add-apps/use-catalog-action";
import { AppCover } from "@/components/apps/app-cover";
import { AppIcon } from "@/components/apps/app-icon";
import { InstallAppDialog } from "@/components/apps/install-app-dialog";
import type { CatalogItem } from "@/features/apps/catalog-filter";

export interface SpotlightPreviewProps {
  readonly item: CatalogItem;
  readonly onDetails: () => void;
}

/** The active app result, larger, with its one action and a way into the full details. */
export function SpotlightPreview({ item, onDetails }: SpotlightPreviewProps) {
  const t = useTranslations("spotlight");
  const { action, installing, setInstalling } = useCatalogAction(item);
  const { entry, state } = item;
  return (
    <aside
      aria-label={t("preview")}
      className="hidden min-w-0 flex-1 flex-col gap-3.5 bg-well p-5 md:flex"
    >
      <AppCover accent={entry.accent} icon={entry.icon} size="preview" />
      <div className="flex items-center gap-3">
        <AppIcon
          accent={entry.accent}
          className="size-12 rounded-[0.9375rem] p-3"
          icon={entry.icon}
          size="rail"
        />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-bold text-lg">{entry.name}</span>
          <span className="text-[13px] text-muted-foreground">{t(`appState.${state}`)}</span>
        </div>
      </div>
      <p className="line-clamp-4 text-muted-foreground text-sm leading-relaxed">
        {entry.description}
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        {action === null ? null : <CatalogActionButton appName={entry.name} target={action} />}
        <Button
          className="bg-accent font-semibold text-accent-foreground hover:bg-accent/80"
          onClick={onDetails}
          rounded="xl"
          type="button"
          variant="ghost"
        >
          {t("details")}
        </Button>
      </div>
      <InstallAppDialog entry={entry} onOpenChange={setInstalling} open={installing} />
    </aside>
  );
}
