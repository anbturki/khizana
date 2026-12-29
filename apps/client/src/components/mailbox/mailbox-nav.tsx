"use client";

import { cn } from "@anbase/ui";
import { Bot, Inbox, type LucideIcon, Send, Settings } from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import {
  MAILBOX_SCREEN,
  MAILBOX_SCREENS,
  type MailboxScreen,
  mailboxPath,
} from "@/features/mailbox/params";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { MAILBOX_TONE } from "./tone";

interface NavEntry {
  readonly screen: MailboxScreen;
  readonly icon: LucideIcon;
}

const NAV: readonly NavEntry[] = [
  { screen: MAILBOX_SCREEN.agents, icon: Bot },
  { screen: MAILBOX_SCREEN.inbox, icon: Inbox },
  { screen: MAILBOX_SCREEN.sent, icon: Send },
  { screen: MAILBOX_SCREEN.settings, icon: Settings },
];

/** Bottom tabs on a phone, a side column on wider screens; the current tab changes tone only. */
function screenOfSegment(segment: string | null): MailboxScreen {
  const known = MAILBOX_SCREENS.find((screen) => screen === segment);
  return known ?? MAILBOX_SCREEN.agents;
}

export function MailboxNav() {
  const screen = screenOfSegment(useSelectedLayoutSegment());
  const t = useTranslations("mailbox.nav");
  const { workspace } = useWorkspace();
  return (
    <nav
      aria-label={t("label")}
      className="order-last flex shrink-0 gap-0.5 p-1 @3xl:order-first @3xl:w-56 @3xl:flex-col @3xl:p-3"
    >
      {NAV.map(({ screen: target, icon: Icon }) => {
        const current = target === screen;
        return (
          <Link
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex min-h-9 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg font-medium text-xs @3xl:min-h-9 @3xl:flex-none @3xl:flex-row @3xl:justify-start @3xl:gap-2 @3xl:px-3 @3xl:text-sm",
              FOCUS_RING,
              current ? MAILBOX_TONE.soft : "text-muted-foreground hover:text-foreground",
            )}
            href={mailboxPath(workspace.slug, target)}
            key={target}
          >
            <Icon aria-hidden className="size-4" />
            {t(target)}
          </Link>
        );
      })}
    </nav>
  );
}
