import { INSERT_KINDS, type InsertKind } from "@/features/pages/canvas-insert";

export const CANVAS_TOOLS = [
  "select",
  "hand",
  "text",
  "rectangle",
  "ellipse",
  "line",
  "image",
  "note",
] as const;
export type CanvasTool = (typeof CANVAS_TOOLS)[number];
export const CANVAS_TOOL = {
  select: "select",
  hand: "hand",
  text: "text",
  rectangle: "rectangle",
  ellipse: "ellipse",
  line: "line",
  image: "image",
  note: "note",
} as const satisfies Record<CanvasTool, CanvasTool>;

/** Tools that change the page, offered only in edit mode. */
export const EDIT_TOOLS = ["text", "rectangle", "ellipse", "line", "image", "note"] as const;
export const SHAPE_TOOLS = ["rectangle", "ellipse", "line"] as const;
export type ShapeTool = (typeof SHAPE_TOOLS)[number];

/** The single-key shortcut that picks each tool. */
export const TOOL_KEYS = {
  select: "v",
  hand: "h",
  text: "t",
  rectangle: "r",
  ellipse: "o",
  line: "l",
  image: "i",
  note: "n",
} as const satisfies Record<CanvasTool, string>;

/** A tool that draws a new element inside a board. */
export function isDrawTool(tool: CanvasTool): tool is InsertKind {
  return INSERT_KINDS.some((kind) => kind === tool);
}

export function isEditTool(tool: CanvasTool): boolean {
  return EDIT_TOOLS.some((each) => each === tool);
}

export function isShapeTool(tool: CanvasTool): tool is ShapeTool {
  return SHAPE_TOOLS.some((each) => each === tool);
}

export function toolForKey(key: string): CanvasTool | undefined {
  const lower = key.toLowerCase();
  return CANVAS_TOOLS.find((tool) => TOOL_KEYS[tool] === lower);
}

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 4;
export const FIT_PADDING = 0.15;
export const ZOOM_DURATION_MS = 150;
/** How close, in screen pixels, a dragged edge or centre must come to another's to snap. */
export const SNAP_SCREEN_PX = 5;
