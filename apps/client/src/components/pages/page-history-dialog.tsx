"use client";

import {
  Button,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "@anbase/components";
import { History, RotateCcw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { PageVersion } from "@/features/pages/api";
import { usePageVersions, useRestoreVersion } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export interface PageHistoryDialogProps {
  readonly pageId: string;
  readonly currentVersion: number;
  readonly canRestore: boolean;
  readonly onRestored: () => void;
  readonly onClose: () => void;
}

function VersionRow({
  version,
  current,
  canRestore,
  onRestore,
  pending,
}: {
  version: PageVersion;
  current: boolean;
  canRestore: boolean;
  onRestore: () => void;
  pending: boolean;
}) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const savedAt = format.dateTime(new Date(version.createdAt), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-sm">
          {t("versionNumber", { version: version.version })}
        </span>
        <span className="text-muted-foreground text-xs">{savedAt}</span>
      </span>
      {current ? (
        <span className="text-muted-foreground text-xs">{t("currentVersion")}</span>
      ) : null}
      {canRestore && !current ? (
        <Button
          aria-label={t("restoreVersion", { version: version.version })}
          disabled={pending}
          onClick={onRestore}
          size="sm"
          type="button"
          variant="outline"
        >
          <RotateCcw aria-hidden />
          {t("restore")}
        </Button>
      ) : null}
    </li>
  );
}

/** The page's saved versions; restoring one saves it as the newest body. */
export function PageHistoryDialog(props: PageHistoryDialogProps) {
  const { pageId, currentVersion, canRestore, onRestored, onClose } = props;
  const t = useTranslations("pages");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const versions = usePageVersions(workspace.id, pageId);
  const restore = useRestoreVersion(workspace.id, pageId);

  function onOpenChange(open: boolean) {
    if (!open) onClose();
  }

  function body() {
    if (versions.isPending) return <LoadingRegion label={states("loading")} />;
    if (versions.isError) {
      return <ErrorRegion error={versions.error} onRetry={() => versions.refetch()} />;
    }
    if (versions.data.data.length === 0) {
      return <EmptyRegion icon={History} title={t("noVersions")} />;
    }
    return (
      <ul className="flex flex-col gap-1">
        {versions.data.data.map((version) => (
          <VersionRow
            canRestore={canRestore}
            current={version.version === currentVersion}
            key={version.version}
            onRestore={() => restore.mutate(version.version, { onSuccess: onRestored })}
            pending={restore.isPending}
            version={version}
          />
        ))}
      </ul>
    );
  }

  return (
    <DialogRoot onOpenChange={onOpenChange} open>
      <DialogContent className="flex max-h-[80%] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("historyTitle")}</DialogTitle>
          <DialogDescription>{t("historyDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">{body()}</div>
        {restore.error === null ? null : (
          <p className="text-destructive text-sm" role="alert">
            {restore.error.message}
          </p>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
