import type { CanvasContent } from "@khizana/shared/host";
import { MarkerType } from "@xyflow/react";
import { boardName } from "@/features/pages/board-edits";
import type { InsertKind } from "@/features/pages/canvas-insert";
import { linksOf, notesOf } from "@/features/pages/canvas-items";
import { BOARD_NODE_TYPE, type BoardFlowNode } from "./board-node";
import { LINK_EDGE_TYPE, type LinkFlowEdge } from "./link-edge";
import { NOTE_NODE_TYPE, type NoteFlowNode } from "./note-node";

export type StageNode = BoardFlowNode | NoteFlowNode;

export interface StageLabels {
  readonly untitledBoard: string;
  readonly frameSize: (w: number, h: number) => string;
  readonly preview: (board: string) => string;
  readonly note: string;
  readonly notePlaceholder: string;
}

export interface StageState {
  readonly content: CanvasContent;
  readonly selected: ReadonlySet<string>;
  readonly linkId: string | null;
  readonly editable: boolean;
  readonly editingId: string | null;
  readonly drawTool: InsertKind | null;
  /** A note placed just now, opened for typing. */
  readonly typingNoteId: string | null;
}

export function stageNodes(state: StageState, labels: StageLabels): StageNode[] {
  const { content, selected, editable } = state;
  const boards: BoardFlowNode[] = content.boards.map((board) => {
    const name = boardName(board, labels.untitledBoard);
    return {
      id: board.id,
      type: BOARD_NODE_TYPE,
      position: { x: board.x, y: board.y },
      width: board.w,
      height: board.h,
      // Boards are drawn at their stored size, so the measure is known without waiting for one.
      measured: { width: board.w, height: board.h },
      selected: selected.has(board.id),
      data: {
        board,
        styles: content.styles,
        name,
        sizeLabel: labels.frameSize(board.w, board.h),
        frameLabel: labels.preview(name),
        editable,
        editing: board.id === state.editingId,
        drawTool: editable ? state.drawTool : null,
      },
    };
  });
  const notes: NoteFlowNode[] = notesOf(content).map((note) => ({
    id: note.id,
    type: NOTE_NODE_TYPE,
    position: { x: note.x, y: note.y },
    width: note.w,
    height: note.h,
    measured: { width: note.w, height: note.h },
    selected: selected.has(note.id),
    data: {
      note,
      editable,
      label: labels.note,
      placeholder: labels.notePlaceholder,
      typing: note.id === state.typingNoteId,
    },
  }));
  return [...boards, ...notes];
}

export function stageEdges(state: StageState): LinkFlowEdge[] {
  return linksOf(state.content).map((link) => ({
    id: link.id,
    type: LINK_EDGE_TYPE,
    source: link.from,
    target: link.to,
    selected: link.id === state.linkId,
    selectable: state.editable,
    markerEnd: { type: MarkerType.ArrowClosed },
    data: { label: link.label },
  }));
}
