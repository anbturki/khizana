export const LOCALES = ["en", "ar"] as const;

export type Locale = (typeof LOCALES)[number];

// Arabic covers a fifth of the app's text; offer it when messages/ar.json has every key.
export const OFFERED_LOCALES: readonly Locale[] = ["en"];

export const DEFAULT_LOCALE: Locale = "en";

const RTL_LOCALES: ReadonlySet<Locale> = new Set(["ar"] satisfies Locale[]);

export function isRtl(locale: Locale): boolean {
  return RTL_LOCALES.has(locale);
}

export function isOfferedLocale(value: string): value is Locale {
  return OFFERED_LOCALES.some((locale) => locale === value);
}
