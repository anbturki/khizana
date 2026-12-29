"use client";

import { cn } from "@anbase/ui";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useAppOpener } from "@/features/apps/app-opener";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** Open for an app a host route mounts; nothing until one does. */
export function OpenAppLinks({ app, name }: { app: string; name: string }) {
  const t = useTranslations("apps");
  const { workspace } = useWorkspace();
  const open = useAppOpener();
  const href = open(workspace.slug, app);
  if (href === null) return null;
  return (
    <Link
      aria-label={t("openNamed", { name })}
      className={cn(
        "flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 font-bold text-xs text-accent-foreground",
        FOCUS_RING,
      )}
      href={href}
    >
      {t("open")}
      <ExternalLink aria-hidden className="size-4 rtl:-scale-x-100" />
    </Link>
  );
}
