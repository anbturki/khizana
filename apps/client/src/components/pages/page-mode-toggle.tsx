"use client";

import { ToggleGroup, ToggleGroupItem } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, cn } from "@anbase/ui";
import { BookOpen, type LucideIcon, PenLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { PAGE_MODES, type PageMode } from "@/features/pages/use-page-mode";

const MODE_ICONS = { read: BookOpen, edit: PenLine } as const satisfies Record<
  PageMode,
  LucideIcon
>;

function isPageMode(value: string): value is PageMode {
  return PAGE_MODES.some((mode) => mode === value);
}

export interface PageModeToggleProps {
  readonly mode: PageMode;
  readonly onChange: (next: PageMode) => void;
}

/** Read | Edit: the selected half differs by tone only, never by size or weight. */
export function PageModeToggle({ mode, onChange }: PageModeToggleProps) {
  const t = useTranslations("pages");
  return (
    <ToggleGroup
      aria-label={t("mode.label")}
      className="gap-0.5 rounded-lg bg-muted p-0.5"
      onValueChange={(value) => {
        if (isPageMode(value)) onChange(value);
      }}
      type="single"
      value={mode}
    >
      {PAGE_MODES.map((option) => {
        const Icon = MODE_ICONS[option];
        return (
          <ToggleGroupItem
            className={cn(
              CONTROL_HEIGHT_CLASSES.xs,
              "rounded-md px-2 text-muted-foreground text-sm data-[state=on]:bg-card data-[state=on]:text-primary-text",
            )}
            key={option}
            value={option}
          >
            <Icon aria-hidden />
            <span className="sr-only md:not-sr-only">{t(`mode.${option}`)}</span>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
