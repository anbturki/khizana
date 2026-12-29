"use client";

import { Button } from "@anbase/components";
import { MAILBOX_APP_ID } from "@khizana/mini-app-mailbox";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { useInstallations } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { MailboxNav } from "./mailbox-nav";

function NotInstalled() {
  const t = useTranslations("mailbox.notInstalled");
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  return (
    <EmptyRegion
      action={
        <Button onClick={() => addApps.open(MAILBOX_APP_ID)} type="button">
          {t("action")}
        </Button>
      }
      description={t("text")}
      title={t("title")}
    />
  );
}

/** The menu and the room for a screen; it lives in the layout, so moving between screens keeps it. */
export function MailboxApp({ children }: { children: ReactNode }) {
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const installed = installations.data?.data.some(
    (item) => item.app === MAILBOX_APP_ID && isInstalled(item),
  );
  if (installations.data !== undefined && installed !== true) return <NotInstalled />;
  return (
    <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
      <MailboxNav />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
