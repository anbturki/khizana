"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { PageFrame } from "@/components/layout/page-frame";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useNotifications } from "@/features/notifications/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { NotificationRow } from "./notification-row";

function InboxBody() {
  const t = useTranslations("notifications");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const notifications = useNotifications(workspace.id);

  if (notifications.isPending) return <LoadingRegion label={states("loading")} />;
  if (notifications.isError) {
    return <ErrorRegion error={notifications.error} onRetry={() => notifications.refetch()} />;
  }
  const items = notifications.data.data;
  if (!items.length) {
    return <EmptyRegion description={t("emptyDescription")} icon={Bell} title={t("emptyTitle")} />;
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((notification) => (
        <NotificationRow key={notification.id} notification={notification} />
      ))}
    </ul>
  );
}

export function NotificationInbox() {
  const t = useTranslations("notifications");
  return (
    <PageFrame description={t("description")} icon={Bell} title={t("title")}>
      <InboxBody />
    </PageFrame>
  );
}
