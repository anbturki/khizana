"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { isOfferedLocale, type Locale, OFFERED_LOCALES } from "@/i18n/config";
import { LOCALE_COOKIE } from "@/i18n/locale-cookie";
import { SegmentedChoice } from "./segmented-choice";

const ONE_YEAR_SECONDS = 31_536_000;

/** Writes the cookie the request config already reads, then renders again in that language. */
export function LocaleChoice() {
  const t = useTranslations("settings.appearance");
  const router = useRouter();
  const current = useLocale();
  const value = isOfferedLocale(current) ? current : null;
  const options = OFFERED_LOCALES.map((locale) => ({
    value: locale,
    label: t(`languages.${locale}`),
  }));

  function choose(locale: Locale) {
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing from browsers Khizana supports.
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
    router.refresh();
  }

  return (
    <SegmentedChoice label={t("language")} onChange={choose} options={options} value={value} />
  );
}
