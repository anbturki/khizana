import type { CanvasContent } from "@khizana/shared/host";
import { boardsInRow, FRAMES } from "./layout";

export const NODE_TONES = ["blue", "green", "amber", "rose", "violet", "slate"] as const;
export type NodeTone = (typeof NODE_TONES)[number];

export const NODE_SHAPES = ["box", "pill", "decision", "store"] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];
export const NODE_SHAPE = {
  box: "box",
  pill: "pill",
  decision: "decision",
  store: "store",
} as const satisfies Record<NodeShape, NodeShape>;

export const EDGE_ROUTES = ["horizontal", "vertical"] as const;
export type EdgeRoute = (typeof EDGE_ROUTES)[number];
export const EDGE_ROUTE = {
  horizontal: "horizontal",
  vertical: "vertical",
} as const satisfies Record<EdgeRoute, EdgeRoute>;

export interface DiagramNode {
  readonly id: string;
  readonly label: string;
  readonly note?: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone: NodeTone;
  readonly shape?: NodeShape;
}

export interface DiagramEdge {
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly dashed?: boolean;
  /** Absent leaves the wire leaving along the axis with the wider gap between the nodes. */
  readonly route?: EdgeRoute;
}

export interface DiagramGroup {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface DiagramSpec {
  readonly boardId: string;
  readonly boardTitle: string;
  readonly heading: string;
  readonly caption: string;
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
  readonly groups?: readonly DiagramGroup[];
}

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Wire {
  readonly path: string;
  readonly labelAt: Point;
}

const TONE_COLOURS: Record<NodeTone, readonly [accent: string, line: string, soft: string]> = {
  blue: ["#3b82f6", "#bfdbfe", "#eff6ff"],
  green: ["#10b981", "#a7f3d0", "#ecfdf5"],
  amber: ["#f59e0b", "#fde68a", "#fffbeb"],
  rose: ["#f43f5e", "#fecdd3", "#fff1f2"],
  violet: ["#8b5cf6", "#ddd6fe", "#f5f3ff"],
  slate: ["#64748b", "#cbd5e1", "#f1f5f9"],
};

const TONE_STYLES = NODE_TONES.map((tone) => {
  const [accent, line, soft] = TONE_COLOURS[tone];
  return `.tone-${tone}{--accent:${accent};--line:${line};--soft:${soft}}`;
});

const DIAGRAM_STYLES = `
.dg{position:relative;width:100%;height:100%;overflow:hidden;color:#0f172a;background:#f8fafc;background-image:radial-gradient(#dbe3ee 1px,transparent 1px);background-size:22px 22px}
.dg-head{position:absolute;left:40px;top:28px;right:40px}
.dg-head h1{font-size:22px;font-weight:700;letter-spacing:-.01em}
.dg-head p{margin-top:6px;font-size:13px;color:#64748b}
.dg-group{position:absolute;border:1.5px dashed #cbd5e1;border-radius:18px;background:rgba(255,255,255,.55)}
.dg-group span{position:absolute;left:14px;top:-10px;padding:0 8px;background:#f8fafc;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748b}
.dg-wires{position:absolute;inset:0}
.dg-wires>path{fill:none;stroke:#94a3b8;stroke-width:1.75}
.dg-wires>path.dashed{stroke-dasharray:5 5}
.dg-node{position:absolute;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 14px;border-radius:12px;background:#fff;border:1px solid var(--line);box-shadow:0 1px 2px rgba(15,23,42,.06),0 6px 16px rgba(15,23,42,.06)}
.dg-node b{font-size:14px;font-weight:600}
.dg-node span{margin-top:3px;font-size:11.5px;line-height:1.35;color:#64748b}
.shape-box::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:0 3px 3px 0;background:var(--accent)}
.shape-pill{border-radius:999px;background:var(--soft)}
.shape-store{border-radius:50%/20px;background:linear-gradient(180deg,var(--soft),#fff)}
.shape-decision{border:0;background:none;box-shadow:none;padding:0 26px}
.shape-decision::before,.shape-decision::after{content:"";position:absolute;z-index:-1;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.shape-decision::before{inset:0;background:var(--accent)}
.shape-decision::after{inset:2px;background:var(--soft)}
.dg-label{position:absolute;z-index:2;transform:translate(-50%,-50%);padding:2px 7px;border-radius:6px;border:1px solid #e2e8f0;background:#fff;font-size:11px;font-weight:600;color:#475569;white-space:nowrap}
${TONE_STYLES.join("\n")}`;

function centre(node: DiagramNode): Point {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

function gapBetween(startA: number, sizeA: number, startB: number, sizeB: number): number {
  return Math.max(startB - (startA + sizeA), startA - (startB + sizeB));
}

function routeOf(from: DiagramNode, to: DiagramNode): EdgeRoute {
  const gapX = gapBetween(from.x, from.w, to.x, to.w);
  const gapY = gapBetween(from.y, from.h, to.y, to.h);
  return gapY > gapX ? EDGE_ROUTE.vertical : EDGE_ROUTE.horizontal;
}

/** An elbow wire from the side of one node that faces the other, ending in an arrow. */
function wireBetween(from: DiagramNode, to: DiagramNode, route: EdgeRoute): Wire {
  const a = centre(from);
  const b = centre(to);
  if (route === EDGE_ROUTE.horizontal) {
    const rightward = b.x > a.x;
    const startX = rightward ? from.x + from.w : from.x;
    const endX = rightward ? to.x : to.x + to.w;
    const midX = (startX + endX) / 2;
    return {
      path: `M${startX} ${a.y} H${midX} V${b.y} H${endX}`,
      labelAt: { x: midX, y: (a.y + b.y) / 2 },
    };
  }
  const downward = b.y > a.y;
  const startY = downward ? from.y + from.h : from.y;
  const endY = downward ? to.y : to.y + to.h;
  const midY = (startY + endY) / 2;
  return {
    path: `M${a.x} ${startY} V${midY} H${b.x} V${endY}`,
    labelAt: { x: (a.x + b.x) / 2, y: midY },
  };
}

function px(point: Point): string {
  return `left:${point.x}px;top:${point.y}px`;
}

function nodeHtml(node: DiagramNode): string {
  const note = node.note === undefined ? "" : `<span>${node.note}</span>`;
  const box = `${px(node)};width:${node.w}px;height:${node.h}px`;
  const shape = node.shape ?? NODE_SHAPE.box;
  return `<div class="dg-node tone-${node.tone} shape-${shape}" style="${box}"><b>${node.label}</b>${note}</div>`;
}

function groupHtml(group: DiagramGroup): string {
  const box = `${px(group)};width:${group.w}px;height:${group.h}px`;
  return `<div class="dg-group" style="${box}"><span>${group.label}</span></div>`;
}

function edgesHtml(spec: DiagramSpec): { paths: string; labels: string } {
  const byId = new Map(spec.nodes.map((node) => [node.id, node]));
  const paths: string[] = [];
  const labels: string[] = [];
  for (const edge of spec.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (from === undefined || to === undefined) {
      throw new Error(`Diagram ${spec.boardId}: edge ${edge.from} to ${edge.to} names no node.`);
    }
    const wire = wireBetween(from, to, edge.route ?? routeOf(from, to));
    const dashed = edge.dashed === true ? ` class="dashed"` : "";
    paths.push(`<path d="${wire.path}"${dashed} marker-end="url(#arrow)"/>`);
    if (edge.label !== undefined) {
      labels.push(`<div class="dg-label" style="${px(wire.labelAt)}">${edge.label}</div>`);
    }
  }
  return { paths: paths.join(""), labels: labels.join("") };
}

/** One diagram board: positioned nodes over an SVG layer of elbow arrows. */
export function diagramContent(spec: DiagramSpec): CanvasContent {
  const { w, h } = FRAMES.diagram;
  const { paths, labels } = edgesHtml(spec);
  const arrow = `<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#94a3b8"/></marker>`;
  const html = [
    `<div class="dg">`,
    `<div class="dg-head"><h1>${spec.heading}</h1><p>${spec.caption}</p></div>`,
    (spec.groups ?? []).map(groupHtml).join(""),
    `<svg class="dg-wires" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${arrow}</defs>${paths}</svg>`,
    spec.nodes.map(nodeHtml).join(""),
    labels,
    `</div>`,
  ].join("");
  return boardsInRow(DIAGRAM_STYLES, [{ id: spec.boardId, title: spec.boardTitle, w, h, html }]);
}
