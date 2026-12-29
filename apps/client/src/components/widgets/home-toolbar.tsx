"use client";

import { Button } from "@anbase/components";
import { Check, Plus, RotateCcw, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";

export interface HomeToolbarProps {
  readonly customizing: boolean;
  readonly onCustomize: () => void;
  readonly onDone: () => void;
  readonly onAddWidget: () => void;
  readonly onReset: () => void;
}

export function HomeToolbar(props: HomeToolbarProps) {
  const t = useTranslations("home.widgets");
  if (!props.customizing) {
    return (
      <div className="flex justify-end">
        <Button onClick={props.onCustomize} size="sm" type="button" variant="ghost">
          <Settings2 aria-hidden />
          {t("customize")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <p className="me-auto text-muted-foreground text-sm">{t("customizeHint")}</p>
      <Button onClick={props.onAddWidget} size="sm" type="button">
        <Plus aria-hidden />
        {t("addWidget")}
      </Button>
      <Button onClick={props.onReset} size="sm" type="button" variant="outline">
        <RotateCcw aria-hidden />
        {t("reset")}
      </Button>
      <Button onClick={props.onDone} size="sm" type="button" variant="outline">
        <Check aria-hidden />
        {t("done")}
      </Button>
    </div>
  );
}
