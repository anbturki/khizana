import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UnsubscribeCard } from "@/components/notifications/unsubscribe-card";
import { UNSUBSCRIBE_TOKEN_PARAM } from "@/lib/unsubscribe-link";

type SearchParams = Record<string, string | string[] | undefined>;

function tokenOf(value: SearchParams[string]): string | null {
  if (typeof value !== "string" || value === "") return null;
  return value;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("unsubscribe");
  return { title: t("metaTitle"), robots: { index: false }, referrer: "no-referrer" };
}

export default async function UnsubscribeConfirmPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const token = tokenOf((await searchParams)[UNSUBSCRIBE_TOKEN_PARAM]);
  return (
    <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-6">
      <UnsubscribeCard token={token} />
    </main>
  );
}
