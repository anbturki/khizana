"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  SheetContent,
  SheetDescription,
  SheetRoot,
  SheetTitle,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import { ArrowLeft, Ellipsis, Maximize2, Minimize2, X } from "lucide-react";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { AppIcon } from "@/components/apps/app-icon";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { openInNewTab, openInNewWindow } from "@/features/apps/app-sheet";
import { useCatalog } from "@/features/apps/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { appPagePath, workspacePath } from "@/lib/routes";

const HEADER_BUTTON =
  "flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground";
const MENU_ITEM = "rounded-2xl px-3.5 py-2.5";

/**
 * The sheet an app's routes render in when opened from a host page. The app's pages, links and
 * URLs are its real routes, so moving around inside it is a client-side transition; closing goes
 * to the workspace home. Expanding only widens the sheet.
 */
export interface AppSheetShellProps {
  readonly initiallyExpanded: boolean;
  readonly children: ReactNode;
}

export function AppSheetShell({ initiallyExpanded, children }: AppSheetShellProps) {
  const t = useTranslations("appSheet");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const app = useSelectedLayoutSegment();
  const catalog = useCatalog();
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const entry = catalog.data?.data.find((one) => one.app === app);
  const name = entry?.name ?? app ?? "";
  const href = app === null ? workspacePath(workspace.slug) : appPagePath(workspace.slug, app);
  const ExpandIcon = expanded ? Minimize2 : Maximize2;
  const content = cn(
    "w-full gap-0 bg-background p-0 shadow-(--shadow-float) transition-[max-width] duration-200",
    expanded ? "sm:max-w-none" : "sm:max-w-2xl",
  );

  function close() {
    router.push(workspacePath(workspace.slug));
  }

  return (
    <SheetRoot onOpenChange={(open) => open || close()} open>
      <SheetContent
        aria-describedby={undefined}
        className={content}
        data-sheet-app={app ?? undefined}
        showCloseButton={false}
        side="right"
      >
        <header className="flex items-center gap-1.5 px-3 py-1.5">
          <button
            aria-label={t("close")}
            className={cn(HEADER_BUTTON, "md:hidden", FOCUS_RING)}
            onClick={close}
            type="button"
          >
            <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
          </button>
          {entry === undefined ? null : (
            <AppIcon
              accent={entry.accent}
              className="size-7 rounded-lg p-1.5"
              icon={entry.icon}
              size="header"
            />
          )}
          <SheetTitle className="min-w-0 flex-1 truncate font-semibold text-sm">{name}</SheetTitle>
          <SheetDescription className="sr-only">{t("description", { name })}</SheetDescription>
          <button
            aria-label={expanded ? t("collapse") : t("expand")}
            className={cn(HEADER_BUTTON, "max-md:hidden", FOCUS_RING)}
            onClick={() => setExpanded(!expanded)}
            type="button"
          >
            <ExpandIcon aria-hidden className="size-4" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label={t("more")}
                className={cn(HEADER_BUTTON, FOCUS_RING)}
                type="button"
              >
                <Ellipsis aria-hidden className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="flex w-56 flex-col gap-0.5 rounded-[1.25rem] bg-card p-2 shadow-(--shadow-menu)"
            >
              <DropdownMenuItem
                className={MENU_ITEM}
                onSelect={() => window.location.assign(window.location.pathname)}
              >
                {t("openPage")}
              </DropdownMenuItem>
              <DropdownMenuItem className={MENU_ITEM} onSelect={() => openInNewTab(href)}>
                {t("openNewTab")}
              </DropdownMenuItem>
              <DropdownMenuItem className={MENU_ITEM} onSelect={() => openInNewWindow(href)}>
                {t("openNewWindow")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            aria-label={t("close")}
            className={cn(HEADER_BUTTON, "max-md:hidden", FOCUS_RING)}
            onClick={close}
            type="button"
          >
            <X aria-hidden className="size-4" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      </SheetContent>
    </SheetRoot>
  );
}
