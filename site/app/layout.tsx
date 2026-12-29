import type { Metadata } from "next";
import Script from "next/script";
import { Provider } from "@/components/provider";
import { fontVariables } from "@/lib/fonts";
import { HOME_DESCRIPTION } from "@/lib/home";
import { appName, siteUrl } from "@/lib/shared";
import "./global.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl("/")),
  title: { default: appName, template: `%s | ${appName}` },
  description: HOME_DESCRIPTION,
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <Provider>{children}</Provider>
        <Script src="/visits.js" />
      </body>
    </html>
  );
}
