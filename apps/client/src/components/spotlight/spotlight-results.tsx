import { useTranslations } from "next-intl";
import type { CatalogItem } from "@/features/apps/catalog-filter";
import { SPOTLIGHT_GROUPS, type SpotlightOption } from "@/features/search/spotlight";
import { SpotlightOptionRow } from "./spotlight-option-row";

export interface SpotlightResultsProps {
  readonly listId: string;
  readonly query: string;
  readonly options: readonly SpotlightOption[];
  readonly activeIndex: number;
  readonly apps: ReadonlyMap<string, CatalogItem>;
  readonly optionElementId: (index: number) => string;
  readonly onPick: (option: SpotlightOption) => void;
  readonly onHover: (index: number) => void;
}

/** One listbox, with a labelled group per kind of result, in the order the options came. */
export function SpotlightResults({
  listId,
  query,
  options,
  activeIndex,
  apps,
  optionElementId,
  onPick,
  onHover,
}: SpotlightResultsProps) {
  const t = useTranslations("spotlight.groups");
  const indexed = options.map((option, index) => ({ option, index }));
  return (
    <div aria-label={t("label")} className="flex flex-col gap-0.5" id={listId} role="listbox">
      {SPOTLIGHT_GROUPS.map((group) => {
        const members = indexed.filter(({ option }) => option.group === group);
        if (!members.length) return null;
        const headingId = `${listId}-${group}`;
        return (
          // biome-ignore lint/a11y/useSemanticElements: ARIA groups options inside a listbox with role group; a fieldset is for form controls.
          <div
            aria-labelledby={headingId}
            className="flex flex-col gap-0.5"
            key={group}
            role="group"
          >
            <p
              className="px-3 pt-2.5 pb-1 font-semibold text-muted-foreground text-xs"
              id={headingId}
            >
              {t(group)}
            </p>
            {members.map(({ option, index }) => (
              <SpotlightOptionRow
                active={index === activeIndex}
                apps={apps}
                elementId={optionElementId(index)}
                key={option.id}
                onHover={() => onHover(index)}
                onPick={() => onPick(option)}
                option={option}
                query={query}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
