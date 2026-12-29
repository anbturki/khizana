"use client";

import type { HostPermission } from "@khizana/shared/host";
import { NEEDS_CONSENT } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { useChangePermissions } from "@/features/apps/hooks";
import {
  grantedOptional,
  hasChanges,
  permissionChanges,
  requiredRows,
} from "@/features/apps/permission-review";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OptionalPermissions } from "./optional-permissions";
import { RequiredPermissions } from "./required-permissions";
import { ReviewFooter } from "./review-footer";
import { ReviewHeader } from "./review-header";

export interface ReviewAccessBodyProps {
  readonly entry: CatalogEntry;
  readonly installation: Installation;
  readonly onDone: () => void;
}

function toggled(list: readonly HostPermission[], permission: HostPermission): HostPermission[] {
  if (list.includes(permission)) return list.filter((item) => item !== permission);
  return [...list, permission];
}

/** Mounted only while the dialog is open, so the draft starts from the current grant each time. */
export function ReviewAccessBody({ entry, installation, onDone }: ReviewAccessBodyProps) {
  const t = useTranslations("review");
  const { workspace } = useWorkspace();
  const change = useChangePermissions(workspace.id);
  const [ticked, setTicked] = useState(() => grantedOptional(entry, installation));
  const canChange = canManageApps(workspace.role);
  const waiting = installation.status === NEEDS_CONSENT;
  const changes = permissionChanges(entry, installation, ticked);
  const noticeKey = canChange ? "pausedOwner" : "pausedMember";
  const submitLabel = waiting ? t("allow") : t("save");

  function submit() {
    change.mutate({ app: entry.app, ...changes }, { onSuccess: onDone });
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-4 md:p-0">
        <ReviewHeader canChange={canChange} entry={entry} workspaceName={workspace.name} />
        {waiting ? (
          <p className="rounded-xl bg-caution px-3.5 py-3 text-caution-foreground text-sm">
            {t(noticeKey, {
              name: entry.name,
              version: installation.availableVersion,
              count: installation.missingPermissions.length,
            })}
          </p>
        ) : null}
        <RequiredPermissions
          appName={entry.name}
          rows={requiredRows(entry, installation)}
          workspaceName={workspace.name}
        />
        <OptionalPermissions
          appName={entry.name}
          onToggle={(permission) => setTicked((list) => toggled(list, permission))}
          permissions={entry.permissions.optional}
          readOnly={!canChange}
          ticked={ticked}
          workspaceName={workspace.name}
        />
        {change.error === null ? null : (
          <p className="text-destructive text-sm" role="alert">
            {change.error.message}
          </p>
        )}
      </div>
      <ReviewFooter
        onSubmit={submit}
        pending={change.isPending}
        submitDisabled={!hasChanges(changes)}
        submitLabel={canChange ? submitLabel : null}
      />
    </>
  );
}
