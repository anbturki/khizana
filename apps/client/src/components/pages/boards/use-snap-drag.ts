"use client";

import type { CanvasContent } from "@khizana/shared/host";
import { type Node, type NodeChange, useKeyPress, useStore, type XYPosition } from "@xyflow/react";
import { useRef, useState } from "react";
import { stageBoxes } from "@/features/pages/canvas-items";
import { boundsOf, GUIDE_AXIS, type Guide, snapBox } from "@/features/pages/canvas-snap";
import { SNAP_SCREEN_PX } from "./canvas-tools";

export interface SnapDrag {
  readonly guides: readonly Guide[];
  readonly start: (nodes: readonly Node[]) => void;
  readonly stop: () => void;
  /**
   * The drag's position changes, constrained by Shift and snapped to the other items; the drop's
   * last change too, since React Flow sends it with the raw pointer position.
   */
  readonly adjust: <N extends Node>(changes: NodeChange<N>[]) => NodeChange<N>[];
}

type Locked = typeof GUIDE_AXIS.x | typeof GUIDE_AXIS.y | null;

function lockedAxis(dx: number, dy: number, shift: boolean): Locked {
  if (!shift) return null;
  return Math.abs(dx) >= Math.abs(dy) ? GUIDE_AXIS.y : GUIDE_AXIS.x;
}

/** Snap guides and Shift-constrained moves for boards and notes dragged on the stage. */
export function useSnapDrag(content: CanvasContent): SnapDrag {
  const [guides, setGuides] = useState<readonly Guide[]>([]);
  const starts = useRef(new Map<string, XYPosition>());
  const shift = useKeyPress("Shift");
  const zoom = useStore((state) => state.transform[2]);

  function adjust<N extends Node>(changes: NodeChange<N>[]): NodeChange<N>[] {
    const moves = changes.flatMap((change) =>
      change.type === "position" && change.position !== undefined
        ? [{ id: change.id, position: change.position }]
        : [],
    );
    const lead = moves[0];
    const origin = lead === undefined ? undefined : starts.current.get(lead.id);
    if (lead === undefined || origin === undefined) return changes;
    const rawX = lead.position.x - origin.x;
    const rawY = lead.position.y - origin.y;
    const locked = lockedAxis(rawX, rawY, shift);
    const dx = locked === GUIDE_AXIS.x ? 0 : rawX;
    const dy = locked === GUIDE_AXIS.y ? 0 : rawY;
    const movingIds = new Set(moves.map((move) => move.id));
    const items = stageBoxes(content);
    const moved = items.flatMap((item) => {
      const from = starts.current.get(item.id);
      return movingIds.has(item.id) && from !== undefined
        ? [{ ...item, x: from.x + dx, y: from.y + dy }]
        : [];
    });
    const others = items.filter((item) => !movingIds.has(item.id));
    if (moved.length === 0) return changes;
    const snap = snapBox(boundsOf(moved), others, SNAP_SCREEN_PX / zoom);
    const snapX = locked === GUIDE_AXIS.x ? 0 : snap.dx;
    const snapY = locked === GUIDE_AXIS.y ? 0 : snap.dy;
    setGuides(snap.guides.filter((guide) => guide.axis !== locked));
    return changes.map((change) => {
      if (change.type !== "position" || !movingIds.has(change.id)) return change;
      const from = starts.current.get(change.id);
      if (from === undefined) return change;
      const position = { x: Math.round(from.x + dx + snapX), y: Math.round(from.y + dy + snapY) };
      return { ...change, position };
    });
  }

  return {
    guides,
    start: (nodes) => {
      starts.current = new Map(nodes.map((node) => [node.id, node.position]));
    },
    stop: () => {
      starts.current = new Map();
      setGuides([]);
    },
    adjust,
  };
}
