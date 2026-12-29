import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AppLibrary } from "@/components/apps/app-library";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("apps");
  return { title: t("title") };
}

export default function AppsPage() {
  return <AppLibrary />;
}
