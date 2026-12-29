"use client";

import { useStore, ViewportPortal } from "@xyflow/react";
import { GUIDE_AXIS, type Guide } from "@/features/pages/canvas-snap";

const LINE_PX = 1;

function guideBox(guide: Guide, width: number) {
  const length = guide.to - guide.from;
  if (guide.axis === GUIDE_AXIS.x) {
    return { left: guide.at - width / 2, top: guide.from, width, height: length };
  }
  return { left: guide.from, top: guide.at - width / 2, width: length, height: width };
}

/** The edges and centres a dragged item snapped to, as thin accent lines on the stage. */
export function SnapGuides({ guides }: { guides: readonly Guide[] }) {
  const zoom = useStore((state) => state.transform[2]);
  if (guides.length === 0) return null;
  return (
    <ViewportPortal>
      {guides.map((guide) => (
        <div
          aria-hidden
          className="pointer-events-none absolute z-[1000] bg-primary"
          key={`${guide.axis}:${guide.at}:${guide.from}`}
          style={guideBox(guide, LINE_PX / zoom)}
        />
      ))}
    </ViewportPortal>
  );
}
