import { History, type LucideIcon, Search } from "lucide-react";
import { AppIcon } from "@/components/apps/app-icon";
import { GlyphTile } from "@/components/apps/glyph-tile";
import { NAV_ICONS } from "@/components/shell/nav-sections";
import type { CatalogItem } from "@/features/apps/catalog-filter";
import type { SpotlightOption } from "@/features/search/spotlight";
import type { DESTINATIONS } from "./use-spotlight-sources";

const GLYPH = "size-9 rounded-[0.6875rem] p-[9px]";
const NEUTRAL = "bg-tint-slate text-ink-slate";

const DESTINATION_ICONS = {
  home: NAV_ICONS.home,
  activity: NAV_ICONS.activity,
  notifications: NAV_ICONS.notifications,
  apps: NAV_ICONS.apps,
  members: NAV_ICONS.settings,
  agents: NAV_ICONS.settings,
} as const satisfies Record<(typeof DESTINATIONS)[number], LucideIcon>;

function isDestination(id: string): id is keyof typeof DESTINATION_ICONS {
  return id in DESTINATION_ICONS;
}

export interface OptionGlyphProps {
  readonly option: SpotlightOption;
  readonly apps: ReadonlyMap<string, CatalogItem>;
}

/** Apps and their items wear the app's tone; recent searches and places stay neutral. */
export function OptionGlyph({ option, apps }: OptionGlyphProps) {
  switch (option.group) {
    case "recent":
      return <GlyphTile className={GLYPH} icon={History} size="rail" tone={NEUTRAL} />;
    case "apps":
      return (
        <AppIcon accent={option.app.accent} className={GLYPH} icon={option.app.icon} size="rail" />
      );
    case "items": {
      const owner = apps.get(option.hit.app)?.entry;
      if (owner === undefined)
        return <GlyphTile className={GLYPH} icon={Search} size="rail" tone={NEUTRAL} />;
      return <AppIcon accent={owner.accent} className={GLYPH} icon={owner.icon} size="rail" />;
    }
    case "goto": {
      const id = option.destination.id;
      const icon = isDestination(id) ? DESTINATION_ICONS[id] : Search;
      return <GlyphTile className={GLYPH} icon={icon} size="rail" tone={NEUTRAL} />;
    }
  }
}
