"use client";

import { cn } from "@anbase/ui";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useUnreadBadge } from "@/features/notifications/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { workspacePath } from "@/lib/routes";

export function NotificationsButton() {
  const t = useTranslations("shell");
  const { workspace } = useWorkspace();
  const badge = useUnreadBadge(workspace.id);
  const label = badge === null ? t("notifications") : t("notificationsUnread", { count: badge });

  return (
    <Link
      aria-label={label}
      className={cn("relative flex rounded-full bg-card p-2", FOCUS_RING)}
      href={workspacePath(workspace.slug, "notifications")}
    >
      <Bell aria-hidden className="size-5" />
      {badge === null ? null : (
        <span
          aria-hidden
          className="absolute end-2 top-2 size-2 rounded-full bg-primary ring-2 ring-card"
        />
      )}
    </Link>
  );
}
