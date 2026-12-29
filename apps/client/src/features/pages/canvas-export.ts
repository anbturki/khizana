import type { Board, CanvasContent, CanvasNote } from "@khizana/shared/host";
import { notesOf } from "./canvas-items";
import { sanitizeBoardHtml } from "./canvas-sanitize";
import { boundsOf } from "./canvas-snap";
import { NOTE_SWATCHES } from "./note-colors";

const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";
const BOARD_BACKGROUND = "#fff";
const NOTE_STYLE =
  "box-sizing:border-box;padding:10px 12px;font:13px/1.4 sans-serif;white-space:pre-wrap;border-radius:6px";
/** Chrome refuses canvases much past 16k a side; this keeps a whole-canvas export well inside. */
const MAX_EXPORT_PX = 8_192;
/** Boards export sharp for screens; a whole canvas at its own size, being large already. */
export const EXPORT_PIXEL_RATIO = { board: 2, canvas: 1 } as const;
const MARGIN = 40;

export const EXPORT_FAILURES = ["tainted", "decode"] as const;
export type ExportFailure = (typeof EXPORT_FAILURES)[number];

export class ExportError extends Error {
  constructor(readonly reason: ExportFailure) {
    super(reason);
  }
}

type Placed = Pick<Board, "x" | "y" | "w" | "h">;

/**
 * A board as XHTML inside a foreignObject. The markup is cleaned first; an SVG drawn as an image
 * runs no scripts and fetches nothing, so web fonts and remote images fall back.
 */
function boardObject(svg: XMLDocument, board: Board, at: Placed): Element {
  const parsed = new DOMParser().parseFromString(
    `<!doctype html><html><body>${sanitizeBoardHtml(board.html)}</body></html>`,
    "text/html",
  );
  const html = parsed.documentElement;
  html.setAttribute(
    "style",
    `width:${board.w}px;height:${board.h}px;overflow:hidden;background:${BOARD_BACKGROUND}`,
  );
  const object = svg.createElementNS(SVG_NS, "foreignObject");
  setFrame(object, at);
  object.append(svg.importNode(html, true));
  return object;
}

function noteObject(svg: XMLDocument, note: CanvasNote): Element {
  const object = svg.createElementNS(SVG_NS, "foreignObject");
  setFrame(object, note);
  const swatch = NOTE_SWATCHES[note.color];
  const div = svg.createElementNS(XHTML_NS, "div");
  div.setAttribute(
    "style",
    `${NOTE_STYLE};width:${note.w}px;height:${note.h}px;background:${swatch.paper};color:${swatch.ink}`,
  );
  div.textContent = note.text;
  object.append(div);
  return object;
}

function setFrame(element: Element, at: Placed) {
  element.setAttribute("x", String(at.x));
  element.setAttribute("y", String(at.y));
  element.setAttribute("width", String(at.w));
  element.setAttribute("height", String(at.h));
}

function svgDocument(styles: string, size: Placed): XMLDocument {
  const svg = document.implementation.createDocument(SVG_NS, "svg", null);
  const root = svg.documentElement;
  root.setAttribute("width", String(size.w));
  root.setAttribute("height", String(size.h));
  root.setAttribute("viewBox", `${size.x} ${size.y} ${size.w} ${size.h}`);
  const style = svg.createElementNS(SVG_NS, "style");
  style.textContent = styles;
  root.append(style);
  return svg;
}

export interface SvgImage {
  readonly svg: string;
  readonly w: number;
  readonly h: number;
}

export function boardSvg(board: Board, styles: string): SvgImage {
  const frame = { x: 0, y: 0, w: board.w, h: board.h };
  const svg = svgDocument(styles, frame);
  svg.documentElement.append(boardObject(svg, board, frame));
  return { svg: new XMLSerializer().serializeToString(svg), w: board.w, h: board.h };
}

/** Every board and note at its place, with a margin around them all. */
export function canvasSvg(content: CanvasContent): SvgImage {
  const notes = notesOf(content);
  const inner = boundsOf([...content.boards, ...notes]);
  const frame = {
    x: inner.x - MARGIN,
    y: inner.y - MARGIN,
    w: inner.w + MARGIN * 2,
    h: inner.h + MARGIN * 2,
  };
  const svg = svgDocument(content.styles, frame);
  for (const board of content.boards) svg.documentElement.append(boardObject(svg, board, board));
  for (const note of notes) svg.documentElement.append(noteObject(svg, note));
  return { svg: new XMLSerializer().serializeToString(svg), w: frame.w, h: frame.h };
}

function exportScale(image: SvgImage, preferred: number): number {
  return Math.min(preferred, MAX_EXPORT_PX / Math.max(image.w, image.h));
}

/** The SVG drawn onto a canvas and read back as a PNG. */
export async function svgToPng(image: SvgImage, preferred: number): Promise<Blob> {
  const element = new Image();
  element.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.svg)}`;
  try {
    await element.decode();
  } catch {
    throw new ExportError("decode");
  }
  const scale = exportScale(image, preferred);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.w * scale);
  canvas.height = Math.round(image.h * scale);
  canvas.getContext("2d")?.drawImage(element, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob === null ? reject(new ExportError("tainted")) : resolve(blob)));
    } catch {
      reject(new ExportError("tainted"));
    }
  });
}

export function svgBlob(image: SvgImage): Blob {
  return new Blob([image.svg], { type: "image/svg+xml" });
}

const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]+/g;

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(UNSAFE_FILE_CHARS, "-").trim() || "canvas";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
