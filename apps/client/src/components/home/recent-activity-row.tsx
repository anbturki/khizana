import { InlineCode } from "@anbase/components";
import { useFormatter, useNow } from "next-intl";
import { ACTOR_GLYPHS } from "@/components/activity/actor-glyphs";
import { GlyphTile } from "@/components/apps/glyph-tile";
import type { ActivityItem } from "@/features/activity/api";

export function RecentActivityRow({ item }: { item: ActivityItem }) {
  const format = useFormatter();
  const now = useNow();
  return (
    <li className="flex items-center gap-3 text-sm">
      <GlyphTile
        className="size-[34px] rounded-full p-2"
        icon={ACTOR_GLYPHS[item.actor.kind]}
        size="rail"
        tone="bg-app-tint text-app-ink"
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-medium">{item.actor.label}</span>
        <InlineCode className="truncate">{item.action}</InlineCode>
      </span>
      <time className="shrink-0 text-[13px] text-muted-foreground" dateTime={item.at}>
        {format.relativeTime(new Date(item.at), now)}
      </time>
    </li>
  );
}
