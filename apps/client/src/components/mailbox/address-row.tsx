"use client";

import { Button, ConfirmDialog, CopyButton } from "@anbase/components";
import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { canManageMailbox } from "@/features/mailbox/agents";
import type { AddressItem } from "@/features/mailbox/api";
import { useReleaseAddress } from "@/features/mailbox/hooks";
import { MAILBOX_PARAMS, MAILBOX_SCREEN, mailboxPath } from "@/features/mailbox/params";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { withParam } from "@/lib/overlay-url";
import { MAILBOX_SURFACE } from "./tone";

/** One address, read-only for members; an owner can release it, which deletes its mail. */
export function AddressRow({ address }: { address: AddressItem }) {
  const t = useTranslations("mailbox.agents");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const release = useReleaseAddress();
  const [confirming, setConfirming] = useState(false);
  const inboxHref = `${mailboxPath(workspace.slug, MAILBOX_SCREEN.inbox)}${withParam("", MAILBOX_PARAMS.address, address.id)}`;
  const state = address.receiving ? t("receiving") : t("notReceiving");

  return (
    <li className={cn("flex min-w-0 flex-wrap items-center gap-2 px-3 py-2", MAILBOX_SURFACE.row)}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-mono text-sm">{address.address}</span>
        <span className="truncate text-muted-foreground text-xs">
          {address.label} · {state}
        </span>
      </div>
      <CopyButton copiedLabel={t("copied")} iconOnly label={t("copy")} text={address.address} />
      <Button asChild size="sm" variant="ghost">
        <Link href={inboxHref}>{t("mail")}</Link>
      </Button>
      {canManageMailbox(workspace.role) ? (
        <Button onClick={() => setConfirming(true)} size="sm" type="button" variant="ghost">
          {t("release")}
        </Button>
      ) : null}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("release")}
        description={t("releaseText")}
        error={release.isError ? release.error.message : null}
        onConfirm={() => release.mutate(address.id, { onSuccess: () => setConfirming(false) })}
        onOpenChange={setConfirming}
        open={confirming}
        pending={release.isPending}
        pendingLabel={t("releasing")}
        title={t("releaseTitle", { address: address.address })}
        variant="destructive"
      />
    </li>
  );
}
