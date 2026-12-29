"use client";

import { Button, EmptyState } from "@anbase/components";
import { cn } from "@anbase/ui";
import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useViews } from "@/features/work/hooks";
import { WORK_PARAMS, workHref } from "@/features/work/params";
import { workBasePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useOverlay } from "@/lib/use-overlay";
import { Screen, ScreenHead } from "./screen";
import { WORK_SURFACE, WORK_TONE } from "./tone";

export function ViewsScreen() {
  const t = useTranslations("work.views");
  const work = useTranslations("work");
  const { workspace } = useWorkspace();
  const views = useViews();
  const form = useOverlay(WORK_PARAMS.newView);
  const edit = useOverlay(WORK_PARAMS.editView);
  const base = workBasePath(workspace.slug);
  if (views.isPending) return <LoadingRegion label={t("loading")} />;
  if (views.isError) return <ErrorRegion error={views.error} onRetry={() => views.refetch()} />;
  const action = (
    <Button className={WORK_TONE.strong} onClick={() => form.open()} type="button">
      <Plus aria-hidden />
      {t("new")}
    </Button>
  );
  return (
    <Screen>
      <ScreenHead actions={action} title={t("title")} />
      {views.data.views.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState description={t("emptyText")} title={t("emptyTitle")} />
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-1">
          {views.data.views.map((view) => (
            <li className={cn("flex items-center gap-1 pr-1", WORK_SURFACE.row)} key={view.id}>
              <Link
                className={cn(
                  "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-sm",
                  FOCUS_RING,
                )}
                href={workHref(base, { [WORK_PARAMS.view]: view.id })}
              >
                <span className="min-w-0 flex-1 truncate">{view.name}</span>
                <span className="shrink-0 text-muted-foreground text-xs">
                  {work(`kind.${view.kind}`)}
                </span>
              </Link>
              <Button
                aria-label={t("editNamed", { name: view.name })}
                onClick={() => edit.open(view.id)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <Pencil aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
