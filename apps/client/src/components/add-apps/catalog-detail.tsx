"use client";

import { Button, DialogTitle } from "@anbase/components";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { AppCover } from "@/components/apps/app-cover";
import { AppIcon } from "@/components/apps/app-icon";
import { InstallAppDialog } from "@/components/apps/install-app-dialog";
import { AppOptions } from "@/components/apps/options/app-options";
import { appTone } from "@/features/apps/appearance";
import type { CatalogItem } from "@/features/apps/catalog-filter";
import { CATALOG_STATES } from "@/features/apps/catalog-filter";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { CatalogActionButton } from "./catalog-action-button";
import { DialogCloseButton } from "./dialog-close-button";
import { PermissionSummary } from "./permission-summary";
import { StateLabel } from "./state-label";
import { ToolSummary } from "./tool-summary";
import { useCatalogAction } from "./use-catalog-action";

export interface CatalogDetailProps {
  readonly item: CatalogItem;
  readonly onBack: () => void;
}

/** One app inside the same dialog: what it is, what it needs, what it may also do, and its action. */
export function CatalogDetail({ item, onBack }: CatalogDetailProps) {
  const t = useTranslations("addApps");
  const { workspace } = useWorkspace();
  const review = useOverlay(OVERLAY_PARAMS.review);
  const { action, installing, setInstalling } = useCatalogAction(item);
  const { entry, state } = item;
  const names = { appName: entry.name, workspaceName: workspace.name, tone: appTone(entry.accent) };
  const reviewable = state !== CATALOG_STATES.available;
  const actionLabel = reviewable ? undefined : t("addTo", { workspace: workspace.name });

  return (
    <>
      <div className="flex items-center gap-3 border-divider border-b px-4 py-2.5 md:px-5 md:py-3">
        <Button
          className="bg-background font-semibold"
          onClick={onBack}
          rounded="xl"
          type="button"
          variant="ghost"
        >
          <ChevronLeft aria-hidden className="rtl:rotate-180" />
          {t("backToList")}
        </Button>
        <span className="flex-1" />
        <DialogCloseButton />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5 md:px-7 md:py-6">
        <AppCover accent={entry.accent} icon={entry.icon} size="detail" />
        <div className="flex items-center gap-4">
          <AppIcon
            accent={entry.accent}
            className="size-16 rounded-[1.25rem] p-[17px]"
            icon={entry.icon}
            size="rail"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle className="font-bold text-2xl tracking-tight md:text-[1.75rem]">
              {entry.name}
            </DialogTitle>
            <p className="flex flex-wrap gap-x-1.5 text-muted-foreground text-sm">
              <span>{t("version", { version: entry.version })}</span>
              <span aria-hidden>·</span>
              <StateLabel className="text-sm" state={state} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-8">
          <p className="min-w-0 flex-[2_1_23.75rem] text-[15px] text-muted-foreground leading-relaxed">
            {entry.description}
          </p>
          <div className="flex min-w-0 flex-[1_1_16.25rem] flex-col gap-5">
            <PermissionSummary
              permissions={entry.permissions.required}
              title={t("needs")}
              {...names}
            />
            <PermissionSummary
              permissions={entry.permissions.optional}
              title={t("canAlso")}
              {...names}
            />
            <ToolSummary tools={entry.tools} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-divider border-t px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-7 md:py-4">
        {item.installation === undefined || !reviewable ? null : (
          <AppOptions
            installation={item.installation}
            triggerClassName="size-10 rounded-xl bg-background text-muted-foreground hover:text-foreground"
          />
        )}
        {reviewable ? (
          <Button
            className="bg-background font-semibold"
            onClick={() => review.open(entry.app)}
            rounded="xl"
            type="button"
            variant="ghost"
          >
            {t("reviewAccess")}
          </Button>
        ) : null}
        {action === null ? null : (
          <CatalogActionButton appName={entry.name} label={actionLabel} target={action} />
        )}
      </div>
      <InstallAppDialog entry={entry} onOpenChange={setInstalling} open={installing} />
    </>
  );
}
