"use client";

import { FileText, SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { FULL_WIDTH } from "@/components/layout/full-width";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { Space } from "@/features/pages/api";
import { useExpandedSpaces } from "@/features/pages/expanded-spaces";
import {
  type HomeFilter,
  homeRows,
  isFiltering,
  KIND_FILTER_ALL,
} from "@/features/pages/home-rows";
import { usePins, useSpaces, useSpaceTrees, useTogglePin } from "@/features/pages/hooks";
import { useLastSpaceId } from "@/features/pages/last-space";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useSlashFocus } from "@/lib/use-slash-focus";
import { CreateSpaceForm } from "./create-space-form";
import { PagesHomeHeader } from "./pages-home-header";
import { SpaceSheet } from "./space-sheet";
import { type TreeQuery, TreeStatus } from "./space-tree-status";

const NO_FILTER: HomeFilter = { kind: KIND_FILTER_ALL, text: "" };

interface SpaceListProps {
  readonly spaces: readonly Space[];
  readonly trees: readonly TreeQuery[];
  readonly filter: HomeFilter;
}

/** One sheet per space, collapsed until opened; while filtering, matches show and the rest step aside. */
function SpaceList({ spaces, trees, filter }: SpaceListProps) {
  const t = useTranslations("pages.home");
  const { workspace } = useWorkspace();
  const pins = usePins(workspace.id);
  const togglePin = useTogglePin(workspace.id);
  const expanded = useExpandedSpaces(workspace.id);
  const pinnedIds = new Set((pins.data?.data ?? []).map((space) => space.id));
  const filtering = isFiltering(filter);
  const sheets = spaces.map((space, index) => {
    const tree = trees[index];
    return { space, tree, rows: homeRows(tree?.data?.data ?? [], filter) };
  });
  const visible = sheets.filter((sheet) => !filtering || sheet.rows.length > 0);
  const stillLoading = trees.some((tree) => tree.isPending);

  if (filtering && visible.length === 0 && !stillLoading) {
    return (
      <EmptyRegion description={t("noMatchDescription")} icon={SearchX} title={t("noMatch")} />
    );
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] items-start gap-3">
      {visible.map(({ space, tree, rows }) => (
        <SpaceSheet
          collapsed={!filtering && !expanded.isExpanded(space.id)}
          key={space.id}
          onToggleCollapsed={() => expanded.toggle(space.id)}
          onTogglePin={() =>
            togglePin.mutate({ spaceId: space.id, pinned: !pinnedIds.has(space.id) })
          }
          pinned={pinnedIds.has(space.id)}
          rows={rows}
          space={space}
          isLoaded={tree?.data !== undefined}
          status={tree === undefined ? null : <TreeStatus tree={tree} />}
        />
      ))}
    </div>
  );
}

function pageCount(trees: readonly TreeQuery[]): number | null {
  if (trees.some((tree) => tree.data === undefined)) return null;
  return trees.reduce((sum, tree) => sum + homeRows(tree.data?.data ?? [], NO_FILTER).length, 0);
}

/** Every page of the workspace, grouped by space, most recently edited first. */
export function PagesHome() {
  const t = useTranslations("pages");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const spaces = useSpaces(workspace.id);
  const list = spaces.data?.data ?? [];
  const trees = useSpaceTrees(
    workspace.id,
    list.map((space) => space.id),
  );
  const lastSpaceId = useLastSpaceId(workspace.id);
  const [filter, setFilter] = useState<HomeFilter>(NO_FILTER);
  const filterRef = useRef<HTMLInputElement>(null);
  useSlashFocus(filterRef);
  const newPageSpace = list.find((space) => space.id === lastSpaceId) ?? list[0] ?? null;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-3" {...FULL_WIDTH}>
      <PagesHomeHeader
        count={spaces.isSuccess ? pageCount(trees) : null}
        spacesLoaded={spaces.isSuccess}
        filter={filter}
        filterRef={filterRef}
        newPageSpace={newPageSpace}
        onFilter={setFilter}
      />
      {spaces.isPending ? <LoadingRegion label={states("loading")} /> : null}
      {spaces.isError ? (
        <ErrorRegion error={spaces.error} onRetry={() => spaces.refetch()} />
      ) : null}
      {spaces.isSuccess && list.length === 0 ? (
        <EmptyRegion
          action={<CreateSpaceForm />}
          description={t("emptyDescription")}
          icon={FileText}
          title={t("emptyTitle")}
        />
      ) : null}
      {list.length > 0 ? <SpaceList filter={filter} spaces={list} trees={trees} /> : null}
    </div>
  );
}
