"use client";

import { cn } from "@anbase/ui";
import { ViewportPortal } from "@xyflow/react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CanvasNodeContext } from "./board-frames";
import { CanvasLayers } from "./canvas-layers";
import { CanvasNotice } from "./canvas-notice";
import { CanvasSidePanel } from "./canvas-side-panel";
import { CanvasStage } from "./canvas-stage";
import { CanvasToolBar } from "./canvas-tool-bar";
import { CANVAS_TOOL } from "./canvas-tools";
import { CanvasZoomBar } from "./canvas-zoom-bar";
import { ElementOutline } from "./element-outline";
import { ExportMenu } from "./export-menu";
import type { BoardSelection } from "./use-board-selection";
import type { CanvasDocument } from "./use-canvas-document";
import { useCanvasEditor } from "./use-canvas-editor";
import { IMAGE_ACCEPT } from "./use-stage-tools";

export interface CanvasEditorProps {
  readonly doc: CanvasDocument;
  /** The page is in edit mode; otherwise the stage only pans, zooms and plays. */
  readonly editable: boolean;
  readonly selection: BoardSelection;
  readonly pageTitle: string;
  readonly onPlay: (boardId: string) => void;
  /** Beside the stage in read mode. */
  readonly aside?: ReactNode;
}

/** The layers, the stage with its floating tools, and the properties of what is selected. */
export function CanvasEditor({
  doc,
  editable,
  selection,
  pageTitle,
  onPlay,
  aside,
}: CanvasEditorProps) {
  const t = useTranslations("pages.canvas");
  const editor = useCanvasEditor(doc, editable, selection, onPlay);
  const { tools, stage, commands, items, elements, editingId, editingBoard } = editor;
  const { content } = doc;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <CanvasLayers
        boards={content.boards}
        editing={
          editable
            ? {
                onRename: (boardId, title) => commands.change(boardId, { title }),
                onMove: commands.moveTo,
              }
            : undefined
        }
        onSelect={(boardId) => editor.pick([boardId])}
        selectedId={stage.board?.id ?? null}
      />
      <div
        aria-label={t("stage")}
        className={cn(
          "@container relative min-h-0 min-w-0 flex-1 outline-none",
          tools.tool === CANVAS_TOOL.note && "[&_.react-flow__pane]:cursor-crosshair",
        )}
        ref={editor.stageRef}
        role="application"
        tabIndex={-1}
      >
        <CanvasNodeContext value={editor.nodeServices}>
          <CanvasStage
            content={content}
            drawTool={editable ? tools.drawTool : null}
            editable={editable}
            editingId={editingId}
            linkId={stage.link?.id ?? null}
            onApply={doc.apply}
            onCheckpoint={doc.checkpoint}
            onConnect={(from, to) => {
              const linkId = items.link(from, to);
              if (linkId !== null) stage.pickLink(linkId);
            }}
            onOpen={(boardId) => (editable ? editor.enterElements(boardId) : onPlay(boardId))}
            onPaneClick={editor.paneClick}
            onPick={editor.pick}
            onPickLink={stage.pickLink}
            onTypeNote={editor.typeNote}
            selected={stage.ids}
            toFlow={editor.toFlow}
            tool={tools.tool}
            typingNoteId={editor.typingNoteId}
          >
            {editingBoard !== undefined && elements.element !== null ? (
              <ViewportPortal>
                <ElementOutline board={editingBoard} element={elements.element} />
              </ViewportPortal>
            ) : null}
          </CanvasStage>
        </CanvasNodeContext>
        <CanvasNotice message={tools.notice} onDismiss={() => tools.say(null)} />
        <input
          accept={IMAGE_ACCEPT}
          aria-hidden
          className="hidden"
          onChange={(event) => {
            void tools.pickFile(event.target.files?.[0]);
            event.target.value = "";
          }}
          ref={tools.fileInput}
          tabIndex={-1}
          type="file"
        />
        <CanvasToolBar
          editing={
            editable
              ? {
                  canAdd: commands.canAdd,
                  canUndo: doc.canUndo,
                  canRedo: doc.canRedo,
                  onAddBoard: commands.add,
                  onUndo: doc.undo,
                  onRedo: doc.redo,
                }
              : undefined
          }
          exportMenu={
            <ExportMenu
              board={stage.board}
              content={content}
              onNotice={tools.say}
              pageTitle={pageTitle}
            />
          }
          onPlay={() => {
            const target = stage.board ?? content.boards[0];
            if (target !== undefined) onPlay(target.id);
          }}
          onTool={tools.choose}
          tool={tools.tool}
        />
        <CanvasZoomBar fit={commands.fit} zoomIn={commands.zoomIn} zoomOut={commands.zoomOut} />
      </div>
      {editable ? <CanvasSidePanel doc={doc} editor={editor} /> : aside}
    </div>
  );
}
