"use client";

import { InlineCode } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { FAILURE } from "@/features/activity/activity-filters";
import type { ActivityItem } from "@/features/activity/api";
import { ActivityDetails } from "./activity-details";
import { ActorAvatar } from "./actor-avatar";
import { AgentName, FailedChip, SourceChip } from "./attribution";
import type { RowWords } from "./use-row-words";

function Sentence({ item, words }: { item: ActivityItem; words: RowWords }) {
  const t = useTranslations("activity");
  const verb = words.verbOf(item);
  const target = words.targetOf(item);
  return (
    <span className="min-w-0 truncate">
      {verb === null ? <InlineCode>{item.action}</InlineCode> : verb}
      {target === null ? null : (
        <>
          {" "}
          <span className="font-medium">{target.title === "" ? t("untitled") : target.title}</span>
        </>
      )}
      {target?.spaceName ? (
        <span className="text-muted-foreground"> {t("inSpace", { space: target.spaceName })}</span>
      ) : null}
    </span>
  );
}

export interface ActivityRowProps {
  readonly item: ActivityItem;
  readonly words: RowWords;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

/** One event on one line (two on a phone); clicking it opens its details in place. */
export function ActivityRow({ item, words, expanded, onToggle }: ActivityRowProps) {
  const format = useFormatter();
  const detailsId = useId();
  const failed = item.result === FAILURE;
  const actor = words.actorOf(item);
  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <li>
      <button
        aria-controls={detailsId}
        aria-expanded={expanded}
        className={cn(
          "flex w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg px-2.5 py-2.5 text-start text-sm md:grid md:min-h-[38px] md:grid-cols-[60px_180px_minmax(0,1fr)_auto_16px] md:gap-x-3 md:py-1",
          expanded ? "bg-accent" : "hover:bg-well",
          failed && "text-destructive",
          FOCUS_RING,
        )}
        onClick={onToggle}
        type="button"
      >
        <time
          className="order-2 ms-auto whitespace-nowrap text-muted-foreground text-xs md:order-none md:ms-0"
          dateTime={item.at}
        >
          {format.dateTime(new Date(item.at), { timeStyle: "short" })}
        </time>
        <span className="order-1 flex min-w-0 items-center gap-2 font-medium md:order-none">
          <ActorAvatar item={item} name={item.actor.label} />
          {item.agent === null ? (
            <span className="truncate">{actor}</span>
          ) : (
            <AgentName agent={item.agent} />
          )}
          <SourceChip source={item.source} />
        </span>
        <span className="order-3 flex min-w-0 basis-full ps-7 md:order-none md:basis-auto md:ps-0">
          <Sentence item={item} words={words} />
        </span>
        <span className="order-4 ps-7 empty:hidden md:order-none md:ps-0 md:empty:block">
          {failed ? <FailedChip /> : null}
        </span>
        <Chevron aria-hidden className="hidden size-4 text-muted-foreground md:block" />
      </button>
      {expanded ? <ActivityDetails id={detailsId} item={item} /> : null}
    </li>
  );
}
