"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@anbase/components";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  ListIndentDecrease,
  ListIndentIncrease,
  type LucideIcon,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { PageTreeItem } from "@/features/pages/api";
import { useArchivePage, useMovePage } from "@/features/pages/hooks";
import { TREE_MOVES, type TreeMove, treeMoves } from "@/features/pages/tree";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { PageKindTile } from "./page-kind-tile";

const MOVE_ICONS = {
  up: ArrowUp,
  down: ArrowDown,
  indent: ListIndentIncrease,
  outdent: ListIndentDecrease,
} as const satisfies Record<TreeMove, LucideIcon>;

export interface PageRowActionsProps {
  readonly page: PageTreeItem;
  readonly items: readonly PageTreeItem[];
  readonly onArchived: (page: PageTreeItem) => void;
}

/** Moves a page through the tree from the keyboard or pointer, or sends it to the trash. */
export function PageRowActions({ page, items, onArchived }: PageRowActionsProps) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const move = useMovePage(workspace.id);
  const archive = useArchivePage(workspace.id);
  const moves = treeMoves(items, page.id);
  const title = page.title === "" ? t("untitled") : page.title;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("rowActions", { title })}
          className="size-7 shrink-0"
          size="icon"
          type="button"
          variant="ghost"
        >
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex items-center gap-2">
          <PageKindTile kind={page.kind} />
          <span className="truncate">{title}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {TREE_MOVES.map((kind) => {
          const request = moves[kind];
          const Icon = MOVE_ICONS[kind];
          return (
            <DropdownMenuItem
              disabled={request === null || move.isPending}
              key={kind}
              onSelect={() => {
                if (request !== null) move.mutate({ pageId: page.id, move: request });
              }}
            >
              <Icon aria-hidden />
              {t(`move.${kind}`)}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={archive.isPending}
          onSelect={() => archive.mutate(page.id, { onSuccess: () => onArchived(page) })}
        >
          <Trash2 aria-hidden />
          {t("moveToTrash")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
