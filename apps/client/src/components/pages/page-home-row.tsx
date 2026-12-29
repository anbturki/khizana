"use client";

import { cn } from "@anbase/ui";
import { Bot } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { AgentName, SourceChip } from "@/components/activity/attribution";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { MCP_SOURCE } from "@/features/activity/activity-filters";
import type { PageTreeItem } from "@/features/pages/api";
import type { HomeRow } from "@/features/pages/home-rows";
import { usePrefetchPage } from "@/features/pages/hooks";
import { useMemberName } from "@/features/workspaces/use-member-name";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { initials } from "@/lib/initials";
import { pagePath } from "@/lib/routes";
import { PageKindTile } from "./page-kind-tile";

const AVATAR =
  "inline-flex size-5 shrink-0 items-center justify-center rounded-full font-bold text-[10px]";
const PATH_SEPARATOR = " / ";
const SHORT = "short" satisfies Intl.RelativeTimeFormatStyle;

/** Who last edited the page: an agent with its MCP chip, a member by name, or nothing if unknown. */
function EditedBy({ page }: { page: PageTreeItem }) {
  const t = useTranslations("pages.home");
  const memberName = useMemberName();
  if (page.updatedAgent) {
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn(AVATAR, "bg-tint-indigo text-ink-indigo")}>
          <Bot aria-hidden className="size-3" />
        </span>
        <AgentName agent={page.updatedAgent} />
        <SourceChip source={MCP_SOURCE} />
      </span>
    );
  }
  if (!page.updatedBy) return null;
  const member = memberName(page.updatedBy);
  const name = member.isYou ? t("you") : member.name;
  if (name === null) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span aria-hidden className={cn(AVATAR, "bg-tint-slate text-ink-slate")}>
        {initials(member.name ?? name, 2)}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}

/** One page on the Pages home: one line on a phone, a table row on wide screens. */
export function PageHomeRow({ row }: { row: HomeRow }) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const now = useNow();
  const { workspace } = useWorkspace();
  const prefetch = usePrefetchPage(workspace.id);
  const { page } = row;
  const title = page.title === "" ? t("untitled") : page.title;
  const path = row.path.map((part) => (part === "" ? t("untitled") : part)).join(PATH_SEPARATOR);

  return (
    <li>
      <Link
        className={cn(
          "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2 py-1.5 text-sm hover:bg-well md:h-9 md:grid-cols-[1.25rem_minmax(0,1fr)_12.5rem_6rem] md:gap-x-3 md:py-0",
          FOCUS_RING,
        )}
        href={pagePath(workspace.slug, page.id)}
        onFocus={() => prefetch(page.id)}
        onMouseEnter={() => prefetch(page.id)}
      >
        <PageKindTile kind={page.kind} />
        <span className="flex min-w-0 flex-col gap-0.5 md:flex-row md:items-center md:gap-2">
          <span className="truncate font-medium md:font-normal">{title}</span>
          <span className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs">
            {path === "" ? null : <span className="truncate">{path}</span>}
          </span>
        </span>
        <span className="hidden min-w-0 text-[13px] text-muted-foreground md:flex">
          <EditedBy page={page} />
        </span>
        <time
          className="whitespace-nowrap text-end text-muted-foreground text-xs md:text-[13px]"
          dateTime={page.updatedAt}
        >
          {format.relativeTime(new Date(page.updatedAt), { now, style: SHORT })}
        </time>
      </Link>
    </li>
  );
}
