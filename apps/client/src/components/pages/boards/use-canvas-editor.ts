"use client";

import { type Board, CANVAS_LIMITS } from "@khizana/shared/host";
import { useReactFlow, type XYPosition } from "@xyflow/react";
import { useTranslations } from "next-intl";
import { type MouseEvent, type RefObject, useRef, useState } from "react";
import type { DrawnArea, InsertKind } from "@/features/pages/canvas-insert";
import { BoardFrames, type CanvasNodeServices } from "./board-frames";
import { CANVAS_TOOL } from "./canvas-tools";
import type { BoardSelection } from "./use-board-selection";
import { type CanvasCommands, useCanvasCommands } from "./use-canvas-commands";
import type { CanvasDocument } from "./use-canvas-document";
import { useCanvasInput } from "./use-canvas-input";
import { type ElementEditing, useElementEditing } from "./use-element-editing";
import { type ItemCommands, useItemCommands } from "./use-item-commands";
import { type StageSelection, useStageSelection } from "./use-stage-selection";
import { type StageTools, useStageTools } from "./use-stage-tools";

interface FlowPoint {
  readonly x: number;
  readonly y: number;
}

export interface CanvasEditorState {
  readonly tools: StageTools;
  readonly stageRef: RefObject<HTMLDivElement | null>;
  readonly elements: ElementEditing;
  readonly commands: CanvasCommands;
  readonly items: ItemCommands;
  readonly stage: StageSelection;
  /** The board in element mode, only while the page is editable. */
  readonly editingId: string | null;
  readonly editingBoard: Board | undefined;
  readonly typingNoteId: string | null;
  readonly nodeServices: CanvasNodeServices;
  readonly pick: (ids: readonly string[]) => void;
  readonly paneClick: (at: FlowPoint) => void;
  readonly enterElements: (boardId: string) => void;
  readonly typeNote: (noteId: string) => void;
  readonly toFlow: (event: MouseEvent) => XYPosition;
}

/** What is selected and in hand on the stage, and how picks and clicks change it. */
export function useCanvasEditor(
  doc: CanvasDocument,
  editable: boolean,
  selection: BoardSelection,
  onPlay: (boardId: string) => void,
): CanvasEditorState {
  const t = useTranslations("pages.canvas");
  const [frames] = useState(() => new BoardFrames());
  const [typingNoteId, setTypingNoteId] = useState<string | null>(null);
  // React Flow clears the selection right after its pane click, which would drop a note just placed.
  const placingNote = useRef(false);
  const tools = useStageTools();
  const stageRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const elements = useElementEditing(doc, frames);
  const commands = useCanvasCommands(doc, selection);
  const items = useItemCommands(doc);
  const stage = useStageSelection(doc.content, selection);
  const editingId = editable ? elements.boardId : null;

  function exitElements() {
    elements.exit();
    stageRef.current?.focus();
  }

  function enterElements(boardId: string) {
    stage.pick([boardId]);
    elements.enter(boardId);
  }

  function pick(ids: readonly string[]) {
    if (placingNote.current && ids.length === 0) return;
    const staysOnEditing = ids.length === 1 && ids[0] === editingId;
    if (editingId !== null && !staysOnEditing) exitElements();
    setTypingNoteId(null);
    stage.pick(ids);
  }

  function draw(boardId: string, kind: InsertKind, area: DrawnArea) {
    const image = tools.image ?? undefined;
    stage.pick([boardId]);
    elements.insert(boardId, { kind, area, text: t("newText"), image });
    tools.done();
  }

  function placeNote(at: FlowPoint) {
    const noteId = items.addNote(at);
    tools.done();
    if (noteId === null) return tools.say(t("noteLimit", { max: CANVAS_LIMITS.notes }));
    placingNote.current = true;
    queueMicrotask(() => {
      placingNote.current = false;
    });
    stage.pick([noteId]);
    setTypingNoteId(noteId);
  }

  function paneClick(at: FlowPoint) {
    if (editingId !== null) exitElements();
    if (editable && tools.tool === CANVAS_TOOL.note) return placeNote(at);
    stage.clear();
  }

  useCanvasInput({
    doc,
    editable,
    frames,
    tools,
    elements,
    commands,
    items,
    stage,
    editingId,
    onPlay,
    enterElements,
    exitElements,
  });

  return {
    tools,
    stageRef,
    elements,
    commands,
    items,
    stage,
    editingId,
    editingBoard: doc.content.boards.find((each) => each.id === editingId),
    typingNoteId,
    nodeServices: {
      frames,
      checkpoint: doc.checkpoint,
      draw,
      writeNote: items.writeNote,
      stopTyping: () => setTypingNoteId(null),
    },
    pick,
    paneClick,
    enterElements,
    typeNote: (noteId) => {
      if (editable) setTypingNoteId(noteId);
    },
    toFlow: (event) => flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
  };
}
