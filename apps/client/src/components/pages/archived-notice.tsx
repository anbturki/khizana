"use client";

import { Alert, AlertDescription, AlertTitle, Button } from "@anbase/components";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRestorePage } from "@/features/pages/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export interface ArchivedNoticeProps {
  readonly pageId: string;
  readonly canRestore: boolean;
  readonly onRestored: () => void;
}

/** Says the page is in the trash, so it reads but does not edit, and offers to bring it back. */
export function ArchivedNotice({ pageId, canRestore, onRestored }: ArchivedNoticeProps) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const restore = useRestorePage(workspace.id);
  return (
    <Alert variant="warning">
      <Trash2 aria-hidden />
      <AlertTitle>{t("inTrashTitle")}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <span>{t("inTrashDescription")}</span>
        {canRestore ? (
          <span>
            <Button
              disabled={restore.isPending}
              onClick={() => restore.mutate(pageId, { onSuccess: onRestored })}
              size="sm"
              type="button"
            >
              <ArchiveRestore aria-hidden />
              {t("restore")}
            </Button>
          </span>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
