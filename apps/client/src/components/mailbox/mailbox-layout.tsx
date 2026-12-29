import { MAILBOX_APP_ID } from "@khizana/mini-app-mailbox";
import { HydrationBoundary } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { catalogKeys, installationKeys } from "@/features/apps/keys";
import { MAILBOX_READS, mailboxReadKey } from "@/features/mailbox/keys";
import { workspaceIdForSlug } from "@/features/workspaces/server";
import { prefetchState } from "@/lib/server/prefetch";
import { MailboxFrame } from "./mailbox-frame";

/** Every Mailbox page's frame: the domains and addresses each screen starts from come before the first paint. */
export async function MailboxLayout({ slug, children }: { slug: string; children: ReactNode }) {
  const id = await workspaceIdForSlug(slug);
  const workspace = id === null ? null : `/api/workspaces/${encodeURIComponent(id)}`;
  const app = `${workspace}/apps/${MAILBOX_APP_ID}`;
  const state = await prefetchState(
    id === null
      ? []
      : [
          { key: catalogKeys.all, path: "/api/apps" },
          { key: installationKeys.detail(id), path: `${workspace}/installations` },
          { key: mailboxReadKey(id, MAILBOX_READS.domains), path: `${app}/domains` },
          { key: mailboxReadKey(id, MAILBOX_READS.addresses), path: `${app}/addresses` },
        ],
  );
  return (
    <HydrationBoundary state={state}>
      <MailboxFrame>{children}</MailboxFrame>
    </HydrationBoundary>
  );
}
