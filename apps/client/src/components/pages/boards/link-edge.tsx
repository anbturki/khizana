"use client";

import { cn } from "@anbase/ui";
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
  useStore,
} from "@xyflow/react";
import { memo } from "react";

export const LINK_EDGE_TYPE = "link";

export interface LinkEdgeData extends Record<string, unknown> {
  readonly label: string;
}

export type LinkFlowEdge = Edge<LinkEdgeData, typeof LINK_EDGE_TYPE>;

const STROKE_PX = 2;
const LABEL_PX = 12;
const HIT_PX = 24;

function LinkEdgeView(props: EdgeProps<LinkFlowEdge>) {
  const zoom = useStore((state) => state.transform[2]);
  const [path, labelX, labelY] = getBezierPath(props);
  const label = props.data?.label ?? "";
  const colour = props.selected ? "var(--primary)" : "var(--muted-foreground)";
  return (
    <>
      <BaseEdge
        interactionWidth={HIT_PX / zoom}
        markerEnd={props.markerEnd}
        path={path}
        style={{ stroke: colour, strokeWidth: STROKE_PX / zoom }}
      />
      {label === "" ? null : (
        <EdgeLabelRenderer>
          <div
            className={cn(
              "pointer-events-none absolute whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-foreground shadow-sm",
              props.selected && "text-primary-text",
            )}
            style={{
              fontSize: LABEL_PX / zoom,
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const LinkEdge = memo(LinkEdgeView);
