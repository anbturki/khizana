import type { DensityLevel } from "@anbase/ui";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, IBM_Plex_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { InstallPromptCapture } from "@/components/pwa/install-prompt-capture";
import { ServiceWorkerRegistration } from "@/components/pwa/service-worker-registration";
import { isRtl, type Locale } from "@/i18n/config";
import { PWA } from "@/lib/pwa";
import { AuthPortProvider } from "@/providers/auth-port-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Plus Jakarta Sans has no Arabic glyphs; the stack in globals.css falls through to this one.
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

const DENSITY = "compact" satisfies DensityLevel;

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Sets the theme class before the first paint, so a dark visitor never sees the light page first.
// Same key and rule as next-themes (storage "theme", "system" follows the device), which then takes over.
const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||((t===null||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light"}catch(_){}})()`;

export const metadata: Metadata = {
  title: { default: PWA.name, template: `%s - ${PWA.name}` },
  description: PWA.description,
  icons: {
    icon: { url: PWA.adaptiveIconPath, type: "image/svg+xml" },
    apple: PWA.appleTouchIconPath,
  },
  appleWebApp: { capable: true, title: PWA.name, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PWA.lightColor },
    { media: "(prefers-color-scheme: dark)", color: PWA.darkColor },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = (await getLocale()) as Locale;
  return (
    <html
      suppressHydrationWarning
      data-density={DENSITY}
      lang={locale}
      dir={isRtl(locale) ? "rtl" : "ltr"}
      className={`${jakarta.variable} ${plexArabic.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link crossOrigin="use-credentials" href={PWA.manifestPath} rel="manifest" />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string with no input; React would escape a script's text children */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="flex h-full flex-col">
        <QueryProvider>
          <ThemeProvider>
            <NextIntlClientProvider>
              <AuthPortProvider>{children}</AuthPortProvider>
              <ServiceWorkerRegistration />
              <InstallPromptCapture />
            </NextIntlClientProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
