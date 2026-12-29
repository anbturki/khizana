"use client";

import { Button, Popover, PopoverContent, PopoverTrigger } from "@anbase/components";
import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import {
  CONTENT_WIDTHS,
  DISPLAY_SCOPE,
  DISPLAY_SCOPES,
  DISPLAY_SECTIONS,
  type DisplayScope,
  type PageDisplay,
  TEXT_SIZES,
  TYPEFACES,
} from "@/features/pages/display/page-display";
import type { PageDisplayControl } from "@/features/pages/display/use-page-display";
import { PAGE_MODES } from "@/features/pages/use-page-mode";
import { DisplayChoice } from "./display-choice";
import { DisplayRow, DisplaySectionSwitch } from "./display-section-switch";

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <p className="pt-3 pb-1 font-semibold text-muted-foreground text-xs uppercase tracking-wider">
      {children}
    </p>
  );
}

export interface PageDisplayMenuProps {
  readonly control: PageDisplayControl;
  /** Whether "Open pages in" applies: a member who may only read always reads. */
  readonly mayEdit: boolean;
}

/** How pages look on this device, for this page or for all pages. */
export function PageDisplayMenu({ control, mayEdit }: PageDisplayMenuProps) {
  const t = useTranslations("pages.display");
  const modes = useTranslations("pages.mode");
  const [scope, setScope] = useState<DisplayScope>(DISPLAY_SCOPE.all);
  const settings = control.settingsFor(scope);

  function update<Key extends keyof PageDisplay>(key: Key, value: PageDisplay[Key]) {
    control.update(scope, key, value);
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) setScope(control.hasOverride ? DISPLAY_SCOPE.page : DISPLAY_SCOPE.all);
      }}
    >
      <PopoverTrigger asChild>
        <Button aria-label={t("open")} size="icon-sm" type="button" variant="ghost">
          <SlidersHorizontal aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t("title")} className="w-90 max-w-[calc(100vw-2rem)]">
        <h2 className="pb-3 font-semibold text-base">{t("title")}</h2>
        <DisplayChoice
          className="flex w-full *:flex-1"
          label={t("scope.label")}
          onChange={setScope}
          options={DISPLAY_SCOPES}
          text={(option) => t(`scope.${option}`)}
          value={scope}
        />
        <GroupLabel>{t("reading")}</GroupLabel>
        <DisplayRow>
          {t("textSize.label")}
          <DisplayChoice
            label={t("textSize.label")}
            name={(option) => t(`textSize.${option}`)}
            onChange={(next) => update("textSize", next)}
            options={TEXT_SIZES}
            text={(option) => t(`textSize.short.${option}`)}
            value={settings.textSize}
          />
        </DisplayRow>
        <DisplayRow>
          {t("typeface.label")}
          <DisplayChoice
            label={t("typeface.label")}
            onChange={(next) => update("typeface", next)}
            options={TYPEFACES}
            text={(option) => t(`typeface.${option}`)}
            value={settings.typeface}
          />
        </DisplayRow>
        <DisplayRow>
          {t("width.label")}
          <DisplayChoice
            label={t("width.label")}
            onChange={(next) => update("width", next)}
            options={CONTENT_WIDTHS}
            text={(option) => t(`width.${option}`)}
            value={settings.width}
          />
        </DisplayRow>
        <GroupLabel>{t("show")}</GroupLabel>
        {DISPLAY_SECTIONS.map((section) => (
          <DisplaySectionSwitch
            checked={settings[section]}
            key={section}
            onCheckedChange={(shown) => update(section, shown)}
            section={section}
          />
        ))}
        {mayEdit ? (
          <>
            <GroupLabel>{t("opening")}</GroupLabel>
            <DisplayRow>
              <span className="flex flex-col">
                {t("openIn.label")}
                <small className="text-muted-foreground text-xs">{t("openIn.hint")}</small>
              </span>
              <DisplayChoice
                label={t("openIn.label")}
                onChange={(next) => update("openIn", next)}
                options={PAGE_MODES}
                text={(option) => modes(option)}
                value={settings.openIn}
              />
            </DisplayRow>
          </>
        ) : null}
        <div className="mt-3 flex items-center justify-between gap-3 text-muted-foreground text-xs">
          {t(`appliesTo.${scope}`)}
          <Button onClick={() => control.reset(scope)} size="sm" type="button" variant="ghost">
            {t("reset")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
