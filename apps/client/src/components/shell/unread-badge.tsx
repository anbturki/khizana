import { useTranslations } from "next-intl";

export function UnreadBadge({ count }: { count: string }) {
  const t = useTranslations("shell");
  return (
    <>
      <span
        aria-hidden
        className="min-w-5 rounded-full bg-primary px-1.5 py-px text-center font-bold text-[11px] text-primary-foreground"
      >
        {count}
      </span>
      <span className="sr-only">{t("unreadCount", { count })}</span>
    </>
  );
}
