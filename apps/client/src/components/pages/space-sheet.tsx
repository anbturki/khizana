"use client";

import { Button } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, cn } from "@anbase/ui";
import { ChevronDown, ChevronRight, Pin, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { appTone } from "@/features/apps/appearance";
import type { Space } from "@/features/pages/api";
import { type HomeRow, ROWS_PER_SPACE } from "@/features/pages/home-rows";
import { canEdit } from "@/features/pages/roles";
import { spaceHref } from "@/features/pages/space-href";
import { useNewPage } from "@/features/pages/use-new-page";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { initials } from "@/lib/initials";
import { PageHomeRow } from "./page-home-row";

function SpaceChip({ space }: { space: Space }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-md font-semibold text-[11px]",
        appTone(space.accent),
      )}
    >
      {space.icon ?? initials(space.name, 1)}
    </span>
  );
}

export interface SpaceSheetProps {
  readonly space: Space;
  readonly rows: readonly HomeRow[];
  readonly pinned: boolean;
  readonly onTogglePin: () => void;
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
  /** Shown in place of rows while the space's pages load or after they fail to. */
  readonly status?: ReactNode;
  readonly isLoaded: boolean;
}

/** One space on the Pages home: its header, then its most recently edited pages. */
export function SpaceSheet(props: SpaceSheetProps) {
  const { space, rows, pinned, collapsed } = props;
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const newPage = useNewPage(space.id);
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const shown = showAll ? rows : rows.slice(0, ROWS_PER_SPACE);
  const hidden = rows.length - shown.length;
  const Chevron = collapsed ? ChevronRight : ChevronDown;

  return (
    <section aria-label={space.name} className="rounded-2xl bg-card p-1">
      <div
        className={cn(
          CONTROL_HEIGHT_CLASSES.lg,
          "flex items-center gap-2 ps-1 pe-1 font-semibold text-[13px]",
        )}
      >
        <Button
          aria-controls={listId}
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? "home.expand" : "home.collapse", { space: space.name })}
          onClick={props.onToggleCollapsed}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <Chevron aria-hidden />
        </Button>
        <Link
          className={cn("flex min-w-0 items-center gap-2 rounded-md hover:underline", FOCUS_RING)}
          href={spaceHref(workspace.slug, space)}
        >
          <SpaceChip space={space} />
          <span className="truncate">{space.name}</span>
        </Link>
        {props.isLoaded ? (
          <span className="shrink-0 font-normal text-muted-foreground">
            {t("home.pageCount", { count: rows.length })}
          </span>
        ) : null}
        <span className="flex-1" />
        <Button
          aria-label={t("pin", { space: space.name })}
          aria-pressed={pinned}
          className={pinned ? "bg-muted text-foreground" : "text-muted-foreground"}
          onClick={props.onTogglePin}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <Pin aria-hidden />
        </Button>
        {canEdit(workspace.role) ? (
          <Button
            aria-label={t("home.newPageIn", { space: space.name })}
            disabled={newPage.isPending}
            onClick={() => newPage.create(space.rootPageId)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Plus aria-hidden />
          </Button>
        ) : null}
      </div>
      {collapsed ? null : (
        <div id={listId}>
          {props.status}
          <ul className="flex flex-col">
            {shown.map((row) => (
              <PageHomeRow key={row.page.id} row={row} />
            ))}
          </ul>
          {hidden > 0 ? (
            <Button
              className="w-full justify-start ps-10 text-primary-text"
              onClick={() => setShowAll(true)}
              size="sm"
              type="button"
              variant="ghost"
            >
              {t("home.showMore", { count: hidden })}
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}
