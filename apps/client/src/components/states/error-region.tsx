"use client";

import { Button, ErrorState, StateRegion } from "@anbase/components";
import { ApiError } from "@anbase/query";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

export interface ErrorRegionProps {
  readonly error: unknown;
  readonly onRetry?: () => void;
}

/** A failed load, centred in the space the page has left, with a way to try again. */
export function ErrorRegion({ error, onRetry }: ErrorRegionProps) {
  const t = useTranslations("states");
  const description = error instanceof ApiError ? error.message : t("errorDescription");
  return (
    <StateRegion>
      <div role="alert" className="flex w-full flex-col items-center gap-3">
        <ErrorState className="w-full" title={t("errorTitle")} description={description} />
        {onRetry === undefined ? null : (
          <Button onClick={onRetry} size="sm" type="button" variant="outline">
            <RotateCcw aria-hidden />
            {t("retry")}
          </Button>
        )}
      </div>
    </StateRegion>
  );
}
