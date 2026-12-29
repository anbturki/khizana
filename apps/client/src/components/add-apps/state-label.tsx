import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { CATALOG_STATES, type CatalogState } from "@/features/apps/catalog-filter";

const STATE_TONES = {
  [CATALOG_STATES.available]: "text-muted-foreground",
  [CATALOG_STATES.installed]: "text-primary-text",
  [CATALOG_STATES.needsAccess]: "text-warning",
} as const satisfies Record<CatalogState, string>;

export function StateLabel({ state, className }: { state: CatalogState; className?: string }) {
  const t = useTranslations("addApps.filter");
  return (
    <span className={cn("font-semibold text-[13px]", STATE_TONES[state], className)}>
      {t(state)}
    </span>
  );
}
