import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { pageIdSchema } from "@/features/pages/page-id";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("title") };
}

// PagesShell in the layout renders the page, so it survives moving to another one.
export default async function PageRoute({ params }: PageProps<"/[workspace]/pages/[pageId]">) {
  const { pageId } = await params;
  if (!pageIdSchema.safeParse(pageId).success) notFound();
  return null;
}
