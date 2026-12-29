"use client";

import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { PageTreeItem } from "@/features/pages/api";
import { useExpandedSpaces } from "@/features/pages/expanded-spaces";
import { usePageTree, usePrefetchPage } from "@/features/pages/hooks";
import { canEdit } from "@/features/pages/roles";
import { type ChildrenOf, childrenByParent } from "@/features/pages/tree";
import { type NewPageAction, useNewPage } from "@/features/pages/use-new-page";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";
import { NewPageKindItems } from "./new-page-kind-items";
import { PageKindTile } from "./page-kind-tile";
import { PageRowActions } from "./page-row-actions";
import { SpaceToolbar } from "./space-toolbar";

interface TreeContext {
  readonly items: readonly PageTreeItem[];
  readonly childrenOf: ChildrenOf;
  readonly activeId: string;
  readonly onArchived: (page: PageTreeItem) => void;
}

function TreeLink({ item, active }: { item: PageTreeItem; active: boolean }) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const prefetch = usePrefetchPage(workspace.id);
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-sm transition-colors",
        FOCUS_RING,
        active ? "bg-card text-foreground" : "text-muted-foreground hover:bg-card/60",
      )}
      href={pagePath(workspace.slug, item.id)}
      onFocus={() => prefetch(item.id)}
      onMouseEnter={() => prefetch(item.id)}
    >
      <PageKindTile kind={item.kind} />
      {item.icon === null ? null : <span aria-hidden>{item.icon}</span>}
      <span className="truncate">{item.title === "" ? t("untitled") : item.title}</span>
    </Link>
  );
}

function Branch({ parentId, tree }: { parentId: string; tree: TreeContext }) {
  const children = tree.childrenOf.get(parentId) ?? [];
  if (children.length === 0) return null;
  return (
    <ul className="flex flex-col gap-0.5 ps-4">
      {children.map((item) => (
        <li className="flex flex-col gap-0.5" key={item.id}>
          <div className="flex items-center gap-1">
            <TreeLink active={item.id === tree.activeId} item={item} />
            <PageRowActions items={tree.items} onArchived={tree.onArchived} page={item} />
          </div>
          <Branch parentId={item.id} tree={tree} />
        </li>
      ))}
    </ul>
  );
}

/** Whether `pageId` is `ancestorId` or sits anywhere under it. */
function isWithin(childrenOf: ChildrenOf, ancestorId: string, pageId: string): boolean {
  if (ancestorId === pageId) return true;
  return (childrenOf.get(ancestorId) ?? []).some((child) => isWithin(childrenOf, child.id, pageId));
}

/** A document in one click; the chevron offers every kind. */
function NewPageButton({ newPage, parentId }: { newPage: NewPageAction; parentId: string }) {
  const t = useTranslations("pages");
  return (
    <div className="flex items-center">
      <Button
        className="flex-1 justify-start"
        disabled={newPage.isPending}
        onClick={() => newPage.create(parentId)}
        size="sm"
        type="button"
        variant="ghost"
      >
        <Plus aria-hidden />
        {t("newPage")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("newPageKind")}
            disabled={newPage.isPending}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <NewPageKindItems
            disabled={newPage.isPending}
            onChoose={(kind) => newPage.create(parentId, kind)}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export interface PageTreeProps {
  readonly spaceId: string;
  readonly activeId: string;
}

/** The space's pages as a nested list; the current page is marked by tone only. */
export function PageTree({ spaceId, activeId }: PageTreeProps) {
  const t = useTranslations("pages");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const tree = usePageTree(workspace.id, spaceId);
  const newPage = useNewPage(spaceId);
  const expanded = useExpandedSpaces(workspace.id);
  const open = expanded.isExpanded(spaceId);
  const Chevron = open ? ChevronDown : ChevronRight;
  const items = tree.data?.data ?? [];
  const root = items.find((item) => item.parentId === null);
  if (root === undefined) return null;
  const childrenOf = childrenByParent(items);
  const rootId = root.id;

  function onArchived(page: PageTreeItem) {
    if (!isWithin(childrenOf, page.id, activeId)) return;
    router.push(pagePath(workspace.slug, page.parentId ?? rootId));
  }

  return (
    <nav aria-label={t("treeLabel", { space: root.title })} className="flex flex-col gap-2">
      <SpaceToolbar spaceId={spaceId} />
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1">
          <Button
            aria-expanded={open}
            aria-label={t(open ? "home.collapse" : "home.expand", { space: root.title })}
            className="size-7 shrink-0 text-muted-foreground"
            onClick={() => expanded.toggle(spaceId)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Chevron aria-hidden />
          </Button>
          <TreeLink active={root.id === activeId} item={root} />
        </div>
        {open ? (
          <div className="ps-4">
            <Branch parentId={root.id} tree={{ items, childrenOf, activeId, onArchived }} />
          </div>
        ) : null}
      </div>
      {canEdit(workspace.role) ? <NewPageButton newPage={newPage} parentId={rootId} /> : null}
    </nav>
  );
}
