"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { NEEDS_CONSENT } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { InstallAppDialog } from "./install-app-dialog";

const ACTION_CLASS = "font-bold";

export function AddAppButton({ entry }: { entry: CatalogEntry }) {
  const t = useTranslations("apps");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        aria-label={t("addNamed", { name: entry.name })}
        className={cn(ACTION_CLASS, "bg-accent text-accent-foreground")}
        onClick={() => setOpen(true)}
        rounded="xl"
        type="button"
        variant="ghost"
      >
        {t("add")}
      </Button>
      <InstallAppDialog entry={entry} onOpenChange={setOpen} open={open} />
    </>
  );
}

export function ReviewAccessButton({ installation }: { installation: Installation }) {
  const t = useTranslations("apps");
  const review = useOverlay(OVERLAY_PARAMS.review);
  return (
    <Button
      aria-label={t("reviewNamed", { name: installation.name })}
      className={ACTION_CLASS}
      onClick={() => review.open(installation.app)}
      rounded="xl"
      type="button"
    >
      {t("review")}
    </Button>
  );
}

export function needsReview(installation: Installation | undefined): installation is Installation {
  return installation?.status === NEEDS_CONSENT;
}
