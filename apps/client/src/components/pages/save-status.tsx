"use client";

import { Button } from "@anbase/components";
import { useTranslations } from "next-intl";
import { SAVE_STATE, type SaveState } from "@/features/pages/use-autosave";

export interface SaveStatusProps {
  readonly state: SaveState;
  readonly onRetry: () => void;
}

export function SaveStatus({ state, onRetry }: SaveStatusProps) {
  const t = useTranslations("pages");
  return (
    <span aria-live="polite" className="flex items-center gap-2 text-muted-foreground text-sm">
      {t(`save.${state}`)}
      {state === SAVE_STATE.failed ? (
        <Button onClick={onRetry} size="sm" type="button" variant="ghost">
          {t("retrySave")}
        </Button>
      ) : null}
    </span>
  );
}
