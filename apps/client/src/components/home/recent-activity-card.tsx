"use client";

import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useActivity } from "@/features/activity/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { workspacePath } from "@/lib/routes";
import { RecentActivityRow } from "./recent-activity-row";

export const RECENT_ACTIVITY_COUNT = 3;

function RecentActivityBody() {
  const t = useTranslations("home");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const activity = useActivity(workspace.id);

  if (activity.isPending) return <LoadingRegion label={states("loading")} />;
  if (activity.isError) {
    return <ErrorRegion error={activity.error} onRetry={() => activity.refetch()} />;
  }
  const recent = activity.data.pages.flatMap((page) => page.data).slice(0, RECENT_ACTIVITY_COUNT);
  if (!recent.length) return <p className="text-muted-foreground text-sm">{t("noActivity")}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {recent.map((item) => (
        <RecentActivityRow item={item} key={item.id} />
      ))}
    </ul>
  );
}

export function RecentActivityCard() {
  const t = useTranslations("home");
  const { workspace } = useWorkspace();
  return (
    <SurfaceSection className="flex-[2_1_26rem]" title={t("recentActivity")}>
      <RecentActivityBody />
      <Link
        className={cn("self-start rounded-lg font-semibold text-primary-text text-sm", FOCUS_RING)}
        href={workspacePath(workspace.slug, "activity")}
      >
        {t("allActivity")}
      </Link>
    </SurfaceSection>
  );
}
