"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { isInstalled, NOT_INSTALLED } from "@/features/apps/status";
import { appAnchorId } from "@/lib/routes";
import { AppIcon } from "./app-icon";
import { needsReview, ReviewAccessButton } from "./app-row-action";
import { AppStatusText } from "./app-status-text";
import { OpenAppLinks } from "./open-app-links";
import { AppOptions } from "./options/app-options";
import { PERMISSION_KEYS } from "./permission-labels";
import { RemovedAppActions } from "./removed-app-actions";

const OPTIONS_TRIGGER = "rounded-lg p-2 hover:bg-muted";

export interface AppRowProps {
  readonly entry: CatalogEntry;
  readonly installation: Installation | undefined;
  readonly canManage: boolean;
}

function NeedsAccessNote({ installation }: { installation: Installation }) {
  const t = useTranslations("apps");
  const format = useFormatter();
  const labels = installation.missingPermissions.map((permission) =>
    t(`permission.${PERMISSION_KEYS[permission]}`),
  );
  return (
    <p className="font-semibold text-warning text-xs">
      {t("needsAccessTo", { permissions: format.list(labels, { type: "conjunction" }) })}
    </p>
  );
}

function RowActions({ entry, installation, canManage }: AppRowProps) {
  if (!isInstalled(installation)) {
    if (canManage) return <RemovedAppActions entry={entry} installation={installation} />;
    return <AppStatusText status={NOT_INSTALLED} />;
  }
  const status = installation.status;
  const reviewable = canManage && needsReview(installation);
  return (
    <div className="col-span-2 flex items-center gap-1.5 md:col-span-1">
      <span className="me-auto md:me-0">
        {reviewable ? (
          <ReviewAccessButton installation={installation} />
        ) : (
          <AppStatusText status={status} />
        )}
      </span>
      <OpenAppLinks app={entry.app} name={entry.name} />
      <AppOptions installation={installation} triggerClassName={OPTIONS_TRIGGER} />
    </div>
  );
}

export function AppRow({ entry, installation, canManage }: AppRowProps) {
  return (
    <li
      className="grid scroll-mt-4 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-xl bg-card p-3 target:ring-2 target:ring-ring md:grid-cols-[auto_minmax(0,1fr)_auto]"
      id={appAnchorId(entry.app)}
    >
      <AppIcon accent={entry.accent} icon={entry.icon} size="row" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="truncate font-bold text-sm">{entry.name}</h2>
        {needsReview(installation) ? (
          <NeedsAccessNote installation={installation} />
        ) : (
          <p className="line-clamp-2 text-muted-foreground text-xs">{entry.description}</p>
        )}
      </div>
      <RowActions canManage={canManage} entry={entry} installation={installation} />
    </li>
  );
}
