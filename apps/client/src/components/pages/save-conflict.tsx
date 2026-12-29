"use client";

import { Alert, AlertDescription, AlertTitle, Button } from "@anbase/components";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

export interface SaveConflictProps {
  readonly onLoadLatest: () => void;
  readonly onKeepMine: () => void;
}

/** Shown when a save lost to a newer version: the member picks which body wins. */
export function SaveConflict({ onLoadLatest, onKeepMine }: SaveConflictProps) {
  const t = useTranslations("pages");
  return (
    <Alert role="alert" variant="warning">
      <TriangleAlert aria-hidden />
      <AlertTitle>{t("conflictTitle")}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <span>{t("conflictDescription")}</span>
        <span className="flex flex-wrap gap-2">
          <Button onClick={onLoadLatest} size="sm" type="button" variant="outline">
            {t("loadLatest")}
          </Button>
          <Button onClick={onKeepMine} size="sm" type="button">
            {t("keepMine")}
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  );
}
