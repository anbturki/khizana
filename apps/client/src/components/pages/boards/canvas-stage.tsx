"use client";

import type { CanvasContent } from "@khizana/shared/host";
import {
  Background,
  BackgroundVariant,
  type Connection,
  ConnectionMode,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  ReactFlow,
  useKeyPress,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useTranslations } from "next-intl";
import type { MouseEvent, ReactNode } from "react";
import { changeBox } from "@/features/pages/canvas-items";
import { BOARD_NODE_TYPE, BoardNode } from "./board-node";
import { CANVAS_TOOL, type CanvasTool, FIT_PADDING, MAX_ZOOM, MIN_ZOOM } from "./canvas-tools";
import { LINK_EDGE_TYPE, LinkEdge, type LinkFlowEdge } from "./link-edge";
import { NOTE_NODE_TYPE, NoteNode } from "./note-node";
import { SnapGuides } from "./snap-guides";
import { type StageNode, type StageState, stageEdges, stageNodes } from "./stage-elements";
import { useSnapDrag } from "./use-snap-drag";

const NODE_TYPES: NodeTypes = { [BOARD_NODE_TYPE]: BoardNode, [NOTE_NODE_TYPE]: NoteNode };
const EDGE_TYPES: EdgeTypes = { [LINK_EDGE_TYPE]: LinkEdge };
const DOT_GAP = 22;
const NO_KEY = null;
const ADD_TO_SELECTION_KEYS = ["Shift", "Meta", "Control"];
/** Middle and right buttons pan while the left one draws a selection box. */
const PAN_BUTTONS = [1, 2];

function withNodeChanges(content: CanvasContent, changes: NodeChange<StageNode>[]) {
  let next = content;
  for (const change of changes) {
    if (change.type === "position" && change.position !== undefined) {
      const { x, y } = change.position;
      next = changeBox(next, change.id, { x: Math.round(x), y: Math.round(y) });
    }
    if (change.type === "dimensions" && change.setAttributes && change.dimensions !== undefined) {
      const { width, height } = change.dimensions;
      next = changeBox(next, change.id, { w: Math.round(width), h: Math.round(height) });
    }
  }
  return next;
}

function movesItems(changes: NodeChange<StageNode>[]): boolean {
  return changes.some((change) => change.type === "position" || change.type === "dimensions");
}

function selectedAfter(current: ReadonlySet<string>, changes: NodeChange<StageNode>[]) {
  const next = new Set(current);
  for (const change of changes) {
    if (change.type !== "select") continue;
    if (change.selected) next.add(change.id);
    else next.delete(change.id);
  }
  return next;
}

export interface CanvasStageProps extends Omit<StageState, "drawTool" | "content"> {
  readonly content: CanvasContent;
  readonly tool: CanvasTool;
  readonly drawTool: StageState["drawTool"];
  readonly onApply: (update: (current: CanvasContent) => CanvasContent) => void;
  readonly onCheckpoint: () => void;
  readonly onPick: (ids: readonly string[]) => void;
  readonly onPickLink: (linkId: string) => void;
  readonly onPaneClick: (at: XYPosition) => void;
  readonly onConnect: (from: string, to: string) => void;
  /** Double-click on a board: element mode while editing, play while reading. */
  readonly onOpen: (boardId: string) => void;
  readonly onTypeNote: (noteId: string) => void;
  readonly toFlow: (event: MouseEvent) => XYPosition;
  readonly children?: ReactNode;
}

/** The infinite stage: boards, notes and the links between boards, panned and zoomed. */
export function CanvasStage(props: CanvasStageProps) {
  const { content, selected, editable, tool, onApply } = props;
  const t = useTranslations("pages.canvas");
  const spaceHeld = useKeyPress("Space");
  const hand = tool === CANVAS_TOOL.hand || spaceHeld;
  const snap = useSnapDrag(content);
  const labels = {
    untitledBoard: t("untitledBoard"),
    frameSize: (w: number, h: number) => t("frameSize", { w, h }),
    preview: (board: string) => t("preview", { board }),
    note: t("note"),
    notePlaceholder: t("notePlaceholder"),
  };
  const marquee = editable && !hand && tool === CANVAS_TOOL.select;

  function onNodesChange(changes: NodeChange<StageNode>[]) {
    if (changes.some((change) => change.type === "select")) {
      props.onPick([...selectedAfter(selected, changes)]);
    }
    if (editable && movesItems(changes)) {
      const adjusted = snap.adjust(changes);
      onApply((current) => withNodeChanges(current, adjusted));
    }
  }

  function startDrag(nodes: readonly StageNode[]) {
    props.onCheckpoint();
    snap.start(nodes);
  }

  return (
    <ReactFlow<StageNode, LinkFlowEdge>
      connectionMode={ConnectionMode.Loose}
      deleteKeyCode={NO_KEY}
      edgeTypes={EDGE_TYPES}
      edges={stageEdges(props)}
      edgesFocusable={editable}
      elementsSelectable={!hand}
      fitView
      fitViewOptions={{ padding: FIT_PADDING }}
      maxZoom={MAX_ZOOM}
      minZoom={MIN_ZOOM}
      multiSelectionKeyCode={ADD_TO_SELECTION_KEYS}
      nodeTypes={NODE_TYPES}
      nodes={stageNodes(props, labels)}
      nodesConnectable={editable && props.drawTool === null}
      nodesDraggable={editable && !hand && props.editingId === null && props.drawTool === null}
      onConnect={(connection: Connection) => props.onConnect(connection.source, connection.target)}
      onEdgeClick={(_, edge) => props.onPickLink(edge.id)}
      onNodeDoubleClick={(_, node) => {
        if (node.type === BOARD_NODE_TYPE) props.onOpen(node.id);
        else props.onTypeNote(node.id);
      }}
      onNodeDragStart={(_, __, nodes) => startDrag(nodes)}
      onNodeDragStop={snap.stop}
      onNodesChange={onNodesChange}
      onPaneClick={(event) => props.onPaneClick(props.toFlow(event))}
      onSelectionDragStart={(_, nodes) => startDrag(nodes)}
      onSelectionDragStop={snap.stop}
      panOnDrag={marquee ? PAN_BUTTONS : true}
      panOnScroll
      selectionKeyCode={NO_KEY}
      selectionOnDrag={marquee}
      zoomOnDoubleClick={false}
      zoomOnPinch
    >
      <Background
        bgColor="var(--well)"
        color="var(--border)"
        gap={DOT_GAP}
        variant={BackgroundVariant.Dots}
      />
      <SnapGuides guides={snap.guides} />
      {props.children}
    </ReactFlow>
  );
}
