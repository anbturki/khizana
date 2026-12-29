import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("title") };
}

// PagesShell in the layout renders the spaces list.
export default function PagesPage() {
  return null;
}
