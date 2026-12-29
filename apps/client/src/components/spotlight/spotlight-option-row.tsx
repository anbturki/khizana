import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import type { CatalogItem } from "@/features/apps/catalog-filter";
import type { SpotlightOption } from "@/features/search/spotlight";
import { HighlightedText } from "./highlighted-text";
import { KeyHint } from "./key-hint";
import { OptionGlyph } from "./option-glyph";

export interface SpotlightOptionRowProps {
  readonly option: SpotlightOption;
  readonly query: string;
  readonly elementId: string;
  readonly active: boolean;
  readonly apps: ReadonlyMap<string, CatalogItem>;
  readonly onPick: () => void;
  readonly onHover: () => void;
}

function useOptionText(option: SpotlightOption, apps: ReadonlyMap<string, CatalogItem>) {
  const t = useTranslations("spotlight");
  switch (option.group) {
    case "recent":
      return { title: option.text, sub: t("recentSub") };
    case "apps": {
      const state = apps.get(option.app.app)?.state;
      const sub = state === undefined ? t("appKind") : t(`appState.${state}`);
      return { title: option.app.name, sub };
    }
    case "items":
      return {
        title: option.hit.title,
        sub: apps.get(option.hit.app)?.entry.name ?? option.hit.app,
      };
    case "goto":
      return { title: option.destination.label, sub: t("gotoSub") };
  }
}

/** One result. The active one is tone-filled; the input keeps focus and points at it. */
export function SpotlightOptionRow({
  option,
  query,
  elementId,
  active,
  apps,
  onPick,
  onHover,
}: SpotlightOptionRowProps) {
  const t = useTranslations("spotlight");
  const { title, sub } = useOptionText(option, apps);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input owns the keyboard (Enter picks the active option).
    <div
      aria-selected={active}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-[0.875rem] px-3 py-2",
        active && "bg-accent",
      )}
      id={elementId}
      onClick={onPick}
      onMouseMove={onHover}
      role="option"
      tabIndex={-1}
    >
      <OptionGlyph apps={apps} option={option} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-[15px]">
          <HighlightedText query={query} text={title} />
        </span>
        <span className="truncate text-muted-foreground text-xs">{sub}</span>
      </span>
      {active ? <KeyHint className="hidden md:inline">{t("enterKey")}</KeyHint> : null}
    </div>
  );
}
