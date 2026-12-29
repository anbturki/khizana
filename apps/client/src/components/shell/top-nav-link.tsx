import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LauncherTileAction } from "@/components/home/launcher-tile";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { NAV_ICONS, type NavEntry } from "./nav-sections";
import { UnreadBadge } from "./unread-badge";

export interface TopNavLinkProps {
  readonly entry: NavEntry;
  readonly action: LauncherTileAction;
  readonly active: boolean;
  readonly badge: string | null;
}

/** A top-bar entry: a page link, or a button that opens a dialog. Active changes tone only. */
export function TopNavLink({ entry, action, active, badge }: TopNavLinkProps) {
  const t = useTranslations("shell");
  const Icon = NAV_ICONS[entry];
  const className = cn(
    "flex items-center gap-2 rounded-full px-3 py-1 font-medium text-sm transition-colors",
    FOCUS_RING,
    active
      ? "bg-card text-foreground"
      : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
  );
  const content = (
    <>
      <Icon aria-hidden className={cn("size-4", active && "text-primary-text")} />
      {t(entry)}
      {badge === null ? null : <UnreadBadge count={badge} />}
    </>
  );
  if ("href" in action) {
    return (
      <Link aria-current={active ? "page" : undefined} className={className} href={action.href}>
        {content}
      </Link>
    );
  }
  return (
    <button aria-haspopup="dialog" className={className} onClick={action.onClick} type="button">
      {content}
    </button>
  );
}
