"use client";

import type { Board } from "@khizana/shared/host";
import { type PointerEvent, useState } from "react";
import {
  type BoardPoint,
  type DrawnArea,
  INSERT_KIND,
  type InsertKind,
} from "@/features/pages/canvas-insert";
import { useCanvasNodeContext } from "./board-frames";

// React Flow leaves pointer events on these classes to the element itself.
const OWN_POINTER = "nodrag nopan";

function pointIn(event: PointerEvent<HTMLDivElement>, board: Board): BoardPoint {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * board.w) / rect.width,
    y: ((event.clientY - rect.top) * board.h) / rect.height,
  };
}

function Preview({ kind, area }: { kind: InsertKind; area: DrawnArea }) {
  const { start, end } = area;
  if (kind === INSERT_KIND.line) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute h-0.5 origin-top-left bg-primary"
        style={{ left: start.x, top: start.y, width: length, transform: `rotate(${angle}rad)` }}
      />
    );
  }
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute border border-primary bg-primary/10"
      style={{
        left: Math.min(start.x, end.x),
        top: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x),
        height: Math.abs(end.y - start.y),
        borderRadius: kind === INSERT_KIND.ellipse ? "50%" : undefined,
      }}
    />
  );
}

/** Over a board while a draw tool is on: a click or drag places a new element there. */
export function DrawLayer({ board, kind }: { board: Board; kind: InsertKind }) {
  const { draw } = useCanvasNodeContext();
  const [area, setArea] = useState<DrawnArea | null>(null);

  return (
    <div
      className={`${OWN_POINTER} absolute inset-0 z-10 cursor-crosshair`}
      onPointerCancel={() => setArea(null)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = pointIn(event, board);
        setArea({ start: point, end: point });
      }}
      onPointerMove={(event) => {
        if (area !== null) setArea({ start: area.start, end: pointIn(event, board) });
      }}
      onPointerUp={(event) => {
        if (area === null) return;
        setArea(null);
        draw(board.id, kind, { start: area.start, end: pointIn(event, board) });
      }}
    >
      {area === null ? null : <Preview area={area} kind={kind} />}
    </div>
  );
}
