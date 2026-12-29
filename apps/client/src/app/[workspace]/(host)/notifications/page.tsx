import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NotificationInbox } from "@/components/notifications/notification-inbox";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title") };
}

export default function NotificationsPage() {
  return <NotificationInbox />;
}
