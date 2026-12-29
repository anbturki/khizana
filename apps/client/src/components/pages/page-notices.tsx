"use client";

import { canEdit } from "@/features/pages/roles";
import { type Autosave, SAVE_STATE } from "@/features/pages/use-autosave";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ArchivedNotice } from "./archived-notice";
import { SaveConflict } from "./save-conflict";

export interface PageNoticesProps {
  readonly pageId: string;
  readonly archivedAt: string | null;
  readonly autosave: Autosave;
  readonly onLoadLatest: () => void;
}

/** What stands above any page body: that it is in the trash, or that a save lost to another. */
export function PageNotices({ pageId, archivedAt, autosave, onLoadLatest }: PageNoticesProps) {
  const { workspace } = useWorkspace();
  return (
    <>
      {archivedAt === null ? null : (
        <ArchivedNotice
          canRestore={canEdit(workspace.role)}
          onRestored={onLoadLatest}
          pageId={pageId}
        />
      )}
      {autosave.state === SAVE_STATE.conflict ? (
        <SaveConflict onKeepMine={autosave.keepMine} onLoadLatest={onLoadLatest} />
      ) : null}
    </>
  );
}
