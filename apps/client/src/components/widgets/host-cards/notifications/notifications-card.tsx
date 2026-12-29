"use client";

import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { StatFigure } from "@/components/home/stat-figure";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useUnreadNotifications } from "@/features/notifications/hooks";
import { unreadBadge } from "@/features/notifications/unread-count";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { workspacePath } from "@/lib/routes";

function UnreadSummary() {
  const t = useTranslations("home.widgets");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const unread = useUnreadNotifications(workspace.id);

  if (unread.isPending) return <LoadingRegion label={states("loading")} />;
  if (unread.isError) {
    return <ErrorRegion error={unread.error} onRetry={() => unread.refetch()} />;
  }
  const badge = unreadBadge(unread.data.data.length, unread.data.hasMore);
  return (
    <>
      <StatFigure>{badge ?? "0"}</StatFigure>
      <p className="text-muted-foreground text-sm">{t("unreadNotifications")}</p>
    </>
  );
}

/** How many notifications are waiting, and the way to them. */
export function NotificationsCard() {
  const t = useTranslations("home.widgets");
  const { workspace } = useWorkspace();
  return (
    <SurfaceSection className="h-full gap-3" title={t("cards.notifications")}>
      <UnreadSummary />
      <Link
        className={cn("self-start rounded-lg font-semibold text-primary-text text-sm", FOCUS_RING)}
        href={workspacePath(workspace.slug, "notifications")}
      >
        {t("openNotifications")}
      </Link>
    </SurfaceSection>
  );
}
