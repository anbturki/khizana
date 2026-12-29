import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { CATALOG_FILTERS, type CatalogFilter } from "@/features/apps/catalog-filter";

export interface FilterSegmentsProps {
  readonly value: CatalogFilter;
  readonly onChange: (filter: CatalogFilter) => void;
}

/** A segmented filter; the pressed segment changes tone only, never weight or size. */
export function FilterSegments({ value, onChange }: FilterSegmentsProps) {
  const t = useTranslations("addApps");
  return (
    <fieldset className="flex min-w-0 gap-0.5 overflow-x-auto rounded-[0.875rem] bg-background p-1">
      <legend className="sr-only">{t("filterLabel")}</legend>
      {CATALOG_FILTERS.map((filter) => {
        const pressed = filter === value;
        return (
          <button
            aria-pressed={pressed}
            className={cn(
              "shrink-0 rounded-[0.625rem] px-4 py-2 font-semibold text-[13px] transition-colors",
              FOCUS_RING,
              pressed ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
            key={filter}
            onClick={() => onChange(filter)}
            type="button"
          >
            {t(`filter.${filter}`)}
          </button>
        );
      })}
    </fieldset>
  );
}
