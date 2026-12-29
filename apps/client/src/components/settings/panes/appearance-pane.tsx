"use client";

import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { OFFERED_LOCALES } from "@/i18n/config";
import { RowText, SettingsRow } from "../settings-row";
import { LocaleChoice } from "./locale-choice";
import { ThemeChoice } from "./theme-choice";

export function AppearancePane() {
  const t = useTranslations("settings.appearance");
  return (
    <PanelSection description={t("description")} size="pane" title={t("title")}>
      <div className="flex flex-col">
        <SettingsRow
          control={<ThemeChoice />}
          label={<RowText detail={t("themeDetail")} title={t("theme")} />}
        />
        {OFFERED_LOCALES.length > 1 ? (
          <SettingsRow
            control={<LocaleChoice />}
            label={<RowText detail={t("languageDetail")} title={t("language")} />}
          />
        ) : null}
      </div>
    </PanelSection>
  );
}
