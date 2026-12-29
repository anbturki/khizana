"use client";

import { Button } from "@anbase/components";
import { ApiError } from "@anbase/query";
import { cn } from "@anbase/ui";
import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FULL_WIDTH } from "@/components/layout/full-width";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { usePage } from "@/features/pages/hooks";
import { canEdit } from "@/features/pages/roles";
import { useTreeCollapsed } from "@/features/pages/tree-collapsed";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS, readIdParam } from "@/lib/overlay-url";
import { workspacePath } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";
import { PageBody } from "./page-body";
import { PageHistoryDialog } from "./page-history-dialog";
import { PageScreenSkeleton } from "./page-screen-skeleton";
import { PageTree } from "./page-tree";

const NOT_FOUND = 404;

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === NOT_FOUND;
}

function PageNotFound() {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  return (
    <EmptyRegion
      action={
        <Button asChild variant="outline">
          <Link href={workspacePath(workspace.slug, "pages")}>{t("backToPages")}</Link>
        </Button>
      }
      description={t("notFoundDescription")}
      icon={FileQuestion}
      title={t("notFoundTitle")}
    />
  );
}

/** A page of a space: the space's tree beside it, and the page on one surface to read or edit. */
export function PageScreen({ pageId }: { pageId: string }) {
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const page = usePage(workspace.id, pageId);
  const [generation, setGeneration] = useState(0);
  const tree = useTreeCollapsed();
  const history = useOverlay(OVERLAY_PARAMS.pageHistory);
  const historyOpen = readIdParam(history.params, OVERLAY_PARAMS.pageHistory) === pageId;

  if (page.isPending) return <PageScreenSkeleton label={states("loading")} />;
  if (page.isError) {
    if (isNotFound(page.error)) return <PageNotFound />;
    return <ErrorRegion error={page.error} onRetry={() => page.refetch()} />;
  }

  async function loadLatest() {
    await page.refetch();
    setGeneration((current) => current + 1);
  }

  const switching = page.isPlaceholderData;

  return (
    <div className="flex min-h-0 flex-1 gap-2" {...FULL_WIDTH}>
      {tree.collapsed ? null : (
        <aside className="hidden w-[clamp(12rem,18%,16rem)] shrink-0 flex-col overflow-auto rounded-xl bg-sidebar p-2 md:flex">
          <PageTree activeId={pageId} spaceId={page.data.spaceId} />
        </aside>
      )}
      <div
        aria-busy={switching}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-card",
          // Delayed, so a page that arrives quickly never dims at all.
          switching && "opacity-60 transition-opacity delay-150 duration-200",
        )}
        inert={switching}
      >
        <PageBody
          key={`${page.data.id}:${generation}`}
          onLoadLatest={() => void loadLatest()}
          page={page.data}
        />
      </div>
      {historyOpen ? (
        <PageHistoryDialog
          canRestore={canEdit(workspace.role)}
          currentVersion={page.data.docVersion}
          onClose={history.close}
          onRestored={() => {
            history.close();
            void loadLatest();
          }}
          pageId={pageId}
        />
      ) : null}
    </div>
  );
}
