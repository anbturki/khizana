"use client";

import { Label, Switch } from "@anbase/components";
import { useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import type { DisplaySection } from "@/features/pages/display/page-display";

/** One line of the display settings: what it is on the start side, its control on the end side. */
export function DisplayRow({ children }: { children: ReactNode }) {
  return <div className="flex min-h-9 items-center justify-between gap-3 text-sm">{children}</div>;
}

export interface DisplaySectionSwitchProps {
  readonly section: DisplaySection;
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}

/** Shows or hides one part of the page around its body. */
export function DisplaySectionSwitch({
  section,
  checked,
  onCheckedChange,
}: DisplaySectionSwitchProps) {
  const t = useTranslations("pages.display.sections");
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <DisplayRow>
      <span className="flex flex-col">
        <Label className="font-normal" htmlFor={id}>
          {t(`${section}.label`)}
        </Label>
        <small className="text-muted-foreground text-xs" id={hintId}>
          {t(`${section}.hint`)}
        </small>
      </span>
      <Switch
        aria-describedby={hintId}
        checked={checked}
        id={id}
        onCheckedChange={onCheckedChange}
      />
    </DisplayRow>
  );
}
