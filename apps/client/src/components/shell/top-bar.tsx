"use client";

import { cn } from "@anbase/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useUnreadBadge } from "@/features/notifications/hooks";
import { usePins } from "@/features/pages/hooks";
import { spaceHref } from "@/features/pages/space-href";
import { DEFAULT_SETTINGS_SECTION } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { isSectionActive, workspacePath } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";
import { AccountAvatar } from "./account-avatar";
import { SETTINGS_ENTRY, TOP_BAR_SECTIONS } from "./nav-sections";
import { PinnedSpaceLinks } from "./pinned-space-links";
import { TopNavLink } from "./top-nav-link";
import { UserMenu, useAccountName } from "./user-menu";
import { WorkspaceSwitcher } from "./workspace-switcher";

const BADGED_SECTION = "notifications";

export function TopBar({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const { workspace, user } = useWorkspace();
  const accountName = useAccountName();
  const badge = useUnreadBadge(workspace.id);
  const settings = useOverlay(OVERLAY_PARAMS.settings);
  const pins = usePins(workspace.id);
  // A pinned space's own link marks the page; the Pages section then stays unmarked, so only one
  // link is ever current.
  const onPinnedSpace = (pins.data?.data ?? []).some(
    (space) => spaceHref(workspace.slug, space) === pathname,
  );

  return (
    <header className={cn("flex-wrap items-center gap-2 px-2 py-1", className)}>
      <WorkspaceSwitcher variant="bar" />
      <nav aria-label={t("mainNav")} className="flex flex-1 flex-wrap justify-center gap-1">
        {TOP_BAR_SECTIONS.map((section) => (
          <TopNavLink
            action={{ href: workspacePath(workspace.slug, section) }}
            active={isSectionActive(pathname, workspace.slug, section) && !onPinnedSpace}
            badge={section === BADGED_SECTION ? badge : null}
            entry={section}
            key={section}
          />
        ))}
        <PinnedSpaceLinks />
        <TopNavLink
          action={{ onClick: () => settings.open(DEFAULT_SETTINGS_SECTION) }}
          active={false}
          badge={null}
          entry={SETTINGS_ENTRY}
        />
      </nav>
      <UserMenu side="bottom">
        <button
          aria-label={t("accountLabel", { name: accountName })}
          className={cn("rounded-full", FOCUS_RING)}
          type="button"
        >
          <AccountAvatar image={user.image ?? ""} name={accountName} size="sm" />
        </button>
      </UserMenu>
    </header>
  );
}
