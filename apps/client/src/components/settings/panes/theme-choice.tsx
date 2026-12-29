"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { SegmentedChoice } from "./segmented-choice";

export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoiceValue = (typeof THEME_CHOICES)[number];

function isThemeChoice(value: string | undefined): value is ThemeChoiceValue {
  return (THEME_CHOICES as readonly (string | undefined)[]).includes(value);
}

const noSubscription = () => () => {};

/** The stored theme is unknown during the server render, so nothing is chosen until hydration. */
export function ThemeChoice() {
  const t = useTranslations("settings.appearance");
  const { theme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const value = hydrated && isThemeChoice(theme) ? theme : null;
  const options = THEME_CHOICES.map((choice) => ({ value: choice, label: t(`themes.${choice}`) }));
  return <SegmentedChoice label={t("theme")} onChange={setTheme} options={options} value={value} />;
}
