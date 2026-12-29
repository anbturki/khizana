import { Button, EmptyState, StateRegion } from "@anbase/components";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HOME_PATH } from "@/lib/routes";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <main className="flex flex-1 flex-col">
      <StateRegion>
        <h1 className="sr-only">{t("title")}</h1>
        <EmptyState
          action={
            <Button asChild>
              <Link href={HOME_PATH}>{t("home")}</Link>
            </Button>
          }
          className="w-full"
          description={t("description")}
          icon={SearchX}
          title={t("title")}
        />
      </StateRegion>
    </main>
  );
}
