"use client";

import { cn } from "@anbase/ui";
import { type Board, CANVAS_LIMITS } from "@khizana/shared/host";
import { Handle, type Node, type NodeProps, NodeResizer, Position, useStore } from "@xyflow/react";
import { memo } from "react";
import type { InsertKind } from "@/features/pages/canvas-insert";
import { useCanvasNodeContext } from "./board-frames";
import { LiveBoardFrame, StaticBoardFrame } from "./board-node-frames";
import { DrawLayer } from "./draw-layer";

export const BOARD_NODE_TYPE = "board";

/** Narrower than this on screen, a board draws as a title card; its frame stays mounted. */
const PLACEHOLDER_BELOW_PX = 200;
const LABEL_PX = 12;
const LABEL_GAP_PX = 6;
const PLACEHOLDER_PX = 14;
const HANDLE_PX = 12;

export interface BoardNodeData extends Record<string, unknown> {
  readonly board: Board;
  readonly styles: string;
  readonly name: string;
  readonly sizeLabel: string;
  readonly frameLabel: string;
  /** The page is in edit mode: frames carry the bridge and the board can move and resize. */
  readonly editable: boolean;
  /** This board is in element mode. */
  readonly editing: boolean;
  /** The draw tool in hand, when one is: a click or drag on the board places an element. */
  readonly drawTool: InsertKind | null;
}

export type BoardFlowNode = Node<BoardNodeData, typeof BOARD_NODE_TYPE>;

function BoardLabel({
  data,
  selected,
  zoom,
}: {
  data: BoardNodeData;
  selected: boolean;
  zoom: number;
}) {
  return (
    <div
      className="absolute bottom-full left-0 flex max-w-full items-center gap-1.5 whitespace-nowrap text-muted-foreground"
      style={{ fontSize: LABEL_PX / zoom, marginBottom: LABEL_GAP_PX / zoom }}
    >
      <span
        className={cn("truncate font-medium", selected ? "text-primary-text" : "text-foreground")}
      >
        {data.name}
      </span>
      <span>{data.sizeLabel}</span>
    </div>
  );
}

/**
 * Links start on the right edge and end on the left one. Read-only boards keep the handles too,
 * hidden, since React Flow draws an edge only between handles.
 */
function LinkHandles({ connectable, zoom }: { connectable: boolean; zoom: number }) {
  const size = HANDLE_PX / zoom;
  const className = cn(
    "!border-primary !bg-card",
    connectable ? "opacity-0 group-hover:opacity-100" : "!pointer-events-none opacity-0",
  );
  const style = { width: size, height: size, borderWidth: 2 / zoom };
  return (
    <>
      <Handle
        className={className}
        isConnectable={connectable}
        position={Position.Left}
        style={style}
        type="target"
      />
      <Handle
        className={className}
        isConnectable={connectable}
        position={Position.Right}
        style={style}
        type="source"
      />
    </>
  );
}

function BoardNodeView({ data, selected }: NodeProps<BoardFlowNode>) {
  const zoom = useStore((state) => state.transform[2]);
  const { checkpoint } = useCanvasNodeContext();
  const { board, styles, frameLabel, editable, editing } = data;
  const placeholder = board.w * zoom < PLACEHOLDER_BELOW_PX && !editing;

  return (
    <div
      className={cn(
        "group relative size-full rounded-[4px] bg-white shadow-[0_6px_20px_rgb(29_28_26/0.14)]",
        (selected || editing) && "outline-2 outline-primary",
      )}
    >
      <BoardLabel data={data} selected={selected || editing} zoom={zoom} />
      <LinkHandles connectable={editable && !editing && data.drawTool === null} zoom={zoom} />
      {data.drawTool === null ? null : <DrawLayer board={board} kind={data.drawTool} />}
      {editable ? (
        <NodeResizer
          color="var(--primary)"
          isVisible={selected && !editing}
          maxHeight={CANVAS_LIMITS.maxFrame}
          maxWidth={CANVAS_LIMITS.maxFrame}
          minHeight={CANVAS_LIMITS.minFrame}
          minWidth={CANVAS_LIMITS.minFrame}
          onResizeStart={checkpoint}
        />
      ) : null}
      <div className="size-full overflow-hidden rounded-[4px]">
        {placeholder ? (
          <div
            className="flex size-full items-center justify-center bg-muted px-4 text-center text-muted-foreground"
            style={{ fontSize: PLACEHOLDER_PX / zoom }}
          >
            {data.name}
          </div>
        ) : null}
        <div className={placeholder ? "hidden" : "contents"}>
          {editable ? (
            <LiveBoardFrame board={board} editing={editing} label={frameLabel} styles={styles} />
          ) : (
            <StaticBoardFrame board={board} label={frameLabel} styles={styles} />
          )}
        </div>
      </div>
    </div>
  );
}

export const BoardNode = memo(BoardNodeView);
