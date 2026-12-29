import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, isOfferedLocale, type Locale } from "./config";
import { LOCALE_COOKIE } from "./locale-cookie";

async function pickLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  if (fromCookie !== undefined && isOfferedLocale(fromCookie)) return fromCookie;

  const headerStore = await headers();
  const acceptLanguage = headerStore.get("accept-language") ?? "";
  for (const part of acceptLanguage.split(",")) {
    const tag = part.split(";")[0]?.trim().split("-")[0]?.toLowerCase();
    if (tag !== undefined && isOfferedLocale(tag)) return tag;
  }

  return DEFAULT_LOCALE;
}

type Messages = { [key: string]: string | Messages };

export default getRequestConfig(async () => {
  const locale = await pickLocale();
  // Dynamic so Next chunk-splits per locale instead of bundling every
  // message file into every request. Typed at the boundary because a
  // template-literal specifier gives TypeScript no module to resolve, so the
  // import is `any` and everything downstream of it goes unchecked.
  const { default: messages } = (await import(`../../messages/${locale}.json`)) as {
    default: Messages;
  };
  return { locale, messages };
});
