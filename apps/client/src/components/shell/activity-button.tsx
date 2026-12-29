"use client";

import { cn } from "@anbase/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isSectionActive, workspacePath } from "@/lib/routes";
import { NAV_ICONS } from "./nav-sections";

const Icon = NAV_ICONS.activity;

export function ActivityButton() {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const { workspace } = useWorkspace();
  const active = isSectionActive(pathname, workspace.slug, "activity");

  return (
    <Link
      aria-current={active ? "page" : undefined}
      aria-label={t("activity")}
      className={cn("flex rounded-full p-2", active ? "bg-accent" : "bg-card", FOCUS_RING)}
      href={workspacePath(workspace.slug, "activity")}
    >
      <Icon aria-hidden className="size-5" />
    </Link>
  );
}
