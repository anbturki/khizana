import { getTranslations } from "next-intl/server";
import { LoadingRegion } from "@/components/states/loading-region";

export default async function Loading() {
  const t = await getTranslations("states");
  return <LoadingRegion label={t("loading")} />;
}
