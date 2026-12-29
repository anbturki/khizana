import {
  cleanBoardHtml,
  ELEMENT_WRITE,
  type ElementWrite,
  parseBody,
} from "./canvas-element-edits";

export const INSERT_KINDS = ["text", "rectangle", "ellipse", "line", "image"] as const;
export type InsertKind = (typeof INSERT_KINDS)[number];
export const INSERT_KIND = {
  text: "text",
  rectangle: "rectangle",
  ellipse: "ellipse",
  line: "line",
  image: "image",
} as const satisfies Record<InsertKind, InsertKind>;

export interface BoardPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a pointer went down and came up inside a board, in the board's own pixels. */
export interface DrawnArea {
  readonly start: BoardPoint;
  readonly end: BoardPoint;
}

export interface PlacedImage {
  readonly src: string;
  readonly w: number;
  readonly h: number;
}

export interface InsertSpec {
  readonly kind: InsertKind;
  readonly area: DrawnArea;
  /** The words a new text element starts with. */
  readonly text: string;
  readonly image?: PlacedImage;
}

export type InsertWrite =
  | { readonly result: typeof ELEMENT_WRITE.written; readonly html: string; readonly path: string }
  | Exclude<ElementWrite, { readonly result: typeof ELEMENT_WRITE.written }>;

/** A drag shorter than this is a click: the element gets its default size at that point. */
const CLICK_PX = 4;
const DEFAULT_SIZE = {
  text: { w: 240, h: 40 },
  rectangle: { w: 160, h: 120 },
  ellipse: { w: 160, h: 120 },
  line: { w: 160, h: 0 },
  image: { w: 240, h: 160 },
} as const satisfies Record<InsertKind, { w: number; h: number }>;
const SHAPE_FILL = "#d9d6ce";
const LINE_STROKE = "2px solid #1d1c1a";
const TEXT_SIZE = "24px";
const TAGS = {
  text: "p",
  rectangle: "div",
  ellipse: "div",
  line: "div",
  image: "img",
} as const satisfies Record<InsertKind, string>;

interface Frame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function isClick(area: DrawnArea): boolean {
  const { start, end } = area;
  return Math.abs(end.x - start.x) < CLICK_PX && Math.abs(end.y - start.y) < CLICK_PX;
}

function imageSize(image: PlacedImage | undefined) {
  return image === undefined ? DEFAULT_SIZE.image : { w: image.w, h: image.h };
}

function frameOf(spec: InsertSpec): Frame {
  const { start, end } = spec.area;
  if (isClick(spec.area)) {
    const size = spec.kind === INSERT_KIND.image ? imageSize(spec.image) : DEFAULT_SIZE[spec.kind];
    return { x: start.x, y: start.y, ...size };
  }
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
  };
}

function px(value: number): string {
  return `${Math.round(value)}px`;
}

function place(element: HTMLElement, frame: Frame) {
  element.style.setProperty("position", "absolute");
  element.style.setProperty("left", px(frame.x));
  element.style.setProperty("top", px(frame.y));
  element.style.setProperty("width", px(frame.w));
}

function drawLine(element: HTMLElement, spec: InsertSpec) {
  const { start } = spec.area;
  const end = isClick(spec.area) ? { x: start.x + DEFAULT_SIZE.line.w, y: start.y } : spec.area.end;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const degrees = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
  place(element, { x: start.x, y: start.y, w: length, h: 0 });
  element.style.setProperty("height", "0");
  element.style.setProperty("border-top", LINE_STROKE);
  element.style.setProperty("transform-origin", "0 0");
  element.style.setProperty("transform", `rotate(${degrees.toFixed(2)}deg)`);
}

function build(body: HTMLElement, spec: InsertSpec): HTMLElement {
  const element = body.ownerDocument.createElement(TAGS[spec.kind]);
  const frame = frameOf(spec);
  switch (spec.kind) {
    case INSERT_KIND.text:
      place(element, frame);
      element.style.setProperty("margin", "0");
      element.style.setProperty("font-size", TEXT_SIZE);
      element.textContent = spec.text;
      break;
    case INSERT_KIND.rectangle:
    case INSERT_KIND.ellipse:
      place(element, frame);
      element.style.setProperty("height", px(frame.h));
      element.style.setProperty("background-color", SHAPE_FILL);
      if (spec.kind === INSERT_KIND.ellipse) element.style.setProperty("border-radius", "50%");
      break;
    case INSERT_KIND.line:
      drawLine(element, spec);
      break;
    case INSERT_KIND.image:
      place(element, frame);
      element.style.setProperty("height", px(frame.h));
      element.style.setProperty("object-fit", "cover");
      element.setAttribute("alt", "");
      element.setAttribute("src", spec.image?.src ?? "");
      break;
  }
  return element;
}

/**
 * Board markup with a new element appended at the drawn place, cleaned like every other write.
 * The path names the new element, so the editor can select it once the board reloads.
 */
export function insertElement(html: string, spec: InsertSpec): InsertWrite {
  const body = parseBody(html);
  const tag = TAGS[spec.kind];
  body.append(build(body, spec));
  const written = cleanBoardHtml(body.innerHTML);
  if (written.result !== ELEMENT_WRITE.written) return written;
  const cleaned = parseBody(written.html);
  const last = cleaned.lastElementChild;
  if (last === null || last.tagName.toLowerCase() !== tag) return { result: ELEMENT_WRITE.missing };
  return { ...written, path: `${tag}:${cleaned.children.length - 1}` };
}
