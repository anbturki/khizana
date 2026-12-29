import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { BottomBar } from "./bottom-bar";
import { MobileHeader } from "./mobile-header";
import { TopBar } from "./top-bar";

export const CONTENT_ID = "content";

/** The host's frame: one top bar on wide screens; a header and a bottom bar on phones. */
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const t = useTranslations("shell");
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <a
        className="sr-only rounded-xl bg-card px-4 py-2 font-semibold text-sm focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50"
        href={`#${CONTENT_ID}`}
      >
        {t("skipToContent")}
      </a>
      <TopBar className="hidden md:flex" />
      <MobileHeader className="flex md:hidden" />
      <main className="flex min-h-0 flex-1 flex-col overflow-auto" id={CONTENT_ID} tabIndex={-1}>
        <div className="mx-auto flex w-full max-w-[65rem] flex-1 flex-col gap-4 px-3 py-2 has-[[data-full-width]]:min-h-0 has-[[data-full-width]]:max-w-none has-[[data-full-width]]:gap-2 has-[[data-full-width]]:px-2 has-[[data-full-width]]:pb-2 md:gap-6 md:px-8 md:pt-8 md:pb-14 md:has-[[data-full-width]]:px-2 md:has-[[data-full-width]]:pt-2 md:has-[[data-full-width]]:pb-2">
          {children}
        </div>
      </main>
      <BottomBar className="md:hidden" />
      <WorkspaceOverlays />
    </div>
  );
}
