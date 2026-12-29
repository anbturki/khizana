"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { useTranslations } from "next-intl";
import type { BoardPageDetail } from "@/features/pages/api";
import { usePageDisplay } from "@/features/pages/display/use-page-display";
import { canEdit } from "@/features/pages/roles";
import { useAutosave } from "@/features/pages/use-autosave";
import { PAGE_MODE, usePageMode } from "@/features/pages/use-page-mode";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen, OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { PageNotices } from "../page-notices";
import { PageTitle } from "../page-title";
import { PageTopBar } from "../page-top-bar";
import { BoardDetails } from "./board-details";
import { CanvasEditor } from "./canvas-editor";
import { CanvasPlay } from "./canvas-play";
import { useBoardSelection } from "./use-board-selection";
import { useCanvasDocument } from "./use-canvas-document";

export interface CanvasBodyProps {
  readonly page: BoardPageDetail;
  readonly onLoadLatest: () => void;
}

/** A canvas page: its boards on one infinite stage, read, edited, or played one at a time. */
export function CanvasBody({ page, onLoadLatest }: CanvasBodyProps) {
  const t = useTranslations("pages");
  const { workspace } = useWorkspace();
  const mayEdit = canEdit(workspace.role) && page.archivedAt === null;
  const display = usePageDisplay(page.id);
  const mode = usePageMode(mayEdit, display.display.openIn);
  const editing = mode.mode === PAGE_MODE.edit;
  const autosave = useAutosave({
    workspaceId: workspace.id,
    pageId: page.id,
    docVersion: page.docVersion,
    editing,
  });
  const doc = useCanvasDocument(page.content, autosave);
  const selection = useBoardSelection(doc.content);
  const play = useOverlay(OVERLAY_PARAMS.playBoards);
  const playing = isOverlayOpen(play.params, OVERLAY_PARAMS.playBoards);
  const playBoard = selection.board ?? doc.content.boards[0];
  const pageTitle = page.title === "" ? t("untitled") : page.title;

  function startPlay(boardId: string) {
    selection.select(boardId);
    play.open();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageTopBar
        display={display}
        mayEdit={mayEdit}
        mode={mode}
        onRetrySave={autosave.retry}
        page={page}
        saveState={autosave.state}
      />
      <div className="flex shrink-0 flex-col gap-2 px-4 pt-1 pb-3 md:px-6">
        <PageNotices
          archivedAt={page.archivedAt}
          autosave={autosave}
          onLoadLatest={onLoadLatest}
          pageId={page.id}
        />
        <PageTitle editing={editing} page={page} />
      </div>
      <ReactFlowProvider>
        <CanvasEditor
          aside={display.display.showDetails ? <BoardDetails page={page} /> : null}
          doc={doc}
          editable={editing}
          onPlay={startPlay}
          pageTitle={pageTitle}
          selection={selection}
        />
      </ReactFlowProvider>
      {playing && playBoard !== undefined ? (
        <CanvasPlay
          board={playBoard}
          boards={doc.content.boards}
          links={doc.content.links ?? []}
          onBoard={selection.select}
          onClose={play.close}
          pageTitle={pageTitle}
          styles={doc.content.styles}
        />
      ) : null}
    </div>
  );
}
