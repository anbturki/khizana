import { cn } from "@anbase/ui";
import { Bot } from "lucide-react";
import { isAgentItem, USER_ACTOR } from "@/features/activity/activity-filters";
import type { ActivityItem } from "@/features/activity/api";
import { initials } from "@/lib/initials";
import { ACTOR_GLYPHS } from "./actor-glyphs";

const AVATAR =
  "inline-flex size-5 shrink-0 items-center justify-center rounded-full font-bold text-[10px] [&_svg]:size-3";

/** A person's initials, a robot for an agent, or the actor kind's glyph; decorative beside the name. */
export function ActorAvatar({ item, name }: { item: ActivityItem; name: string }) {
  if (isAgentItem(item)) {
    return (
      <span aria-hidden className={cn(AVATAR, "bg-tint-indigo text-ink-indigo")}>
        <Bot />
      </span>
    );
  }
  if (item.actor.kind === USER_ACTOR) {
    return (
      <span aria-hidden className={cn(AVATAR, "bg-tint-slate text-ink-slate")}>
        {initials(name, 2)}
      </span>
    );
  }
  const Glyph = ACTOR_GLYPHS[item.actor.kind];
  return (
    <span aria-hidden className={cn(AVATAR, "bg-muted text-muted-foreground")}>
      <Glyph />
    </span>
  );
}
