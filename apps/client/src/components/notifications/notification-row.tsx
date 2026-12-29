import { cn } from "@anbase/ui";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { Notification } from "@/features/notifications/api";

export function NotificationRow({ notification }: { notification: Notification }) {
  const t = useTranslations("notifications");
  const format = useFormatter();
  const now = useNow();
  const unread = notification.readAt === null;
  return (
    <li className="flex gap-3 rounded-2xl bg-card p-4">
      <span
        aria-hidden
        className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", unread ? "bg-primary" : "bg-muted")}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-bold text-[15px]">
          {notification.title}
          {unread ? <span className="sr-only">, {t("unread")}</span> : null}
        </span>
        <span className="text-sm">{notification.body}</span>
        <span className="text-muted-foreground text-xs">
          {notification.app} ·{" "}
          <time dateTime={notification.createdAt}>
            {format.relativeTime(new Date(notification.createdAt), now)}
          </time>
        </span>
      </div>
    </li>
  );
}
