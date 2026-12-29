import { cn } from "@anbase/ui";
import type { EffectiveStatus } from "@khizana/shared/host";
import { useTranslations } from "next-intl";

const STATUS_TONES = {
  installed: "text-primary-text",
  disabled: "text-muted-foreground",
  uninstalled: "text-muted-foreground",
  purge_pending: "text-warning",
  purged: "text-muted-foreground",
  needs_consent: "text-warning",
} as const satisfies Record<EffectiveStatus, string>;

export function AppStatusText({ status }: { status: EffectiveStatus }) {
  const t = useTranslations("apps.status");
  return <span className={cn("font-bold text-xs", STATUS_TONES[status])}>{t(status)}</span>;
}
