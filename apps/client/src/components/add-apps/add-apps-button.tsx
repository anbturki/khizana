"use client";

import { Button } from "@anbase/components";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

export function AddAppsButton() {
  const t = useTranslations("addApps");
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  return (
    <Button onClick={() => addApps.open()} rounded="xl" type="button">
      <Plus aria-hidden />
      {t("title")}
    </Button>
  );
}
