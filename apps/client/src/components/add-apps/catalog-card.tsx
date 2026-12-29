"use client";

import { cn } from "@anbase/ui";
import { AppCover } from "@/components/apps/app-cover";
import { AppIcon } from "@/components/apps/app-icon";
import { InstallAppDialog } from "@/components/apps/install-app-dialog";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { CatalogItem } from "@/features/apps/catalog-filter";
import { CatalogActionButton } from "./catalog-action-button";
import { StateLabel } from "./state-label";
import { useCatalogAction } from "./use-catalog-action";

export interface CatalogCardProps {
  readonly item: CatalogItem;
  readonly onSelect: (app: string) => void;
}

/**
 * One app: cover, icon and name, then its state and action. The name is the button that opens
 * the details and its hit area covers the card; the action sits above it. Phones show the
 * state alone, the details hold the action.
 */
export function CatalogCard({ item, onSelect }: CatalogCardProps) {
  const { action, installing, setInstalling } = useCatalogAction(item);
  const { entry, state } = item;
  return (
    <li className="relative flex min-w-0 flex-col gap-2.5 rounded-[1.25rem] bg-well p-2.5 md:gap-3 md:rounded-[1.375rem] md:p-3">
      <AppCover accent={entry.accent} icon={entry.icon} size="card" />
      <div className="flex items-center gap-2.5 px-1 md:gap-3 md:px-1.5">
        <AppIcon
          accent={entry.accent}
          className="size-8 bg-card p-2 md:size-9 md:p-2"
          icon={entry.icon}
          size="rail"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <button
            className={cn(
              "truncate text-start font-bold text-sm after:absolute after:inset-0 after:rounded-[inherit] md:text-base",
              FOCUS_RING,
            )}
            onClick={() => onSelect(entry.app)}
            type="button"
          >
            {entry.name}
          </button>
          <span className="truncate text-muted-foreground text-xs md:text-[13px]">
            {entry.description}
          </span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2.5 px-1 pb-1 md:px-1.5 md:pb-1.5">
        <StateLabel className="text-xs md:text-[13px]" state={state} />
        {action === null ? null : (
          <CatalogActionButton
            appName={entry.name}
            className="relative z-10 hidden md:inline-flex"
            target={action}
          />
        )}
      </div>
      <InstallAppDialog entry={entry} onOpenChange={setInstalling} open={installing} />
    </li>
  );
}
