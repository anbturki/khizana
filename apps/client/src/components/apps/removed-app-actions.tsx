"use client";

import { Button } from "@anbase/components";
import { useFormatter, useTranslations } from "next-intl";
import type { CatalogEntry, Installation } from "@/features/apps/api";
import { useKeepAppData } from "@/features/apps/hooks";
import { NOT_INSTALLED, PURGE_PENDING } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { AddAppButton } from "./app-row-action";

const ACTION_CLASS = "font-bold";

function DeleteDataButton({ installation }: { installation: Installation }) {
  const t = useTranslations("apps.deleteData");
  const overlay = useOverlay(OVERLAY_PARAMS.deleteData);
  return (
    <Button
      aria-label={t("openNamed", { name: installation.name })}
      className={ACTION_CLASS}
      onClick={() => overlay.open(installation.app)}
      rounded="xl"
      type="button"
      variant="ghost"
    >
      {t("open")}
    </Button>
  );
}

function PendingDeletion({ installation }: { installation: Installation }) {
  const t = useTranslations("apps.deleteData");
  const format = useFormatter();
  const { workspace } = useWorkspace();
  const keep = useKeepAppData(workspace.id);
  const when = format.dateTime(new Date(installation.purgeAfter ?? ""), { dateStyle: "medium" });
  return (
    <>
      <span className="me-auto font-bold text-warning text-xs md:me-0">
        {t("pending", { when })}
      </span>
      <Button
        aria-label={t("keepNamed", { name: installation.name })}
        className={ACTION_CLASS}
        disabled={keep.isPending}
        onClick={() => keep.mutate(installation.app)}
        rounded="xl"
        type="button"
        variant="ghost"
      >
        {t("keep")}
      </Button>
    </>
  );
}

export interface RemovedAppActionsProps {
  readonly entry: CatalogEntry;
  readonly installation: Installation | undefined;
}

/** An owner's actions for an app not installed: add it, and delete or keep its old data. */
export function RemovedAppActions({ entry, installation }: RemovedAppActionsProps) {
  const pending = installation?.status === PURGE_PENDING;
  const retained = installation?.status === NOT_INSTALLED;
  return (
    <div className="col-span-2 flex flex-wrap items-center justify-end gap-1.5 md:col-span-1">
      {pending ? <PendingDeletion installation={installation} /> : null}
      {retained ? <DeleteDataButton installation={installation} /> : null}
      <AddAppButton entry={entry} />
    </div>
  );
}
