import {
  CANVAS_CONTENT_VERSION,
  CANVAS_LIMITS,
  type CanvasContent,
  canvasContentSchema,
  PAGE_KIND,
  storedCanvasContentSchema,
} from "@khizana/shared/host";
import type { PageKindAdapter } from "../../application/page-kinds/page-kind-port";
import { htmlText } from "./html-text";

const FIRST_BOARD = { id: "board-1", title: "Board 1", x: 0, y: 0, w: 1440, h: 900, html: "" };
const TEXT_JOIN = "\n";
const BOARD_LEVEL = 1;

function emptyContent(): CanvasContent {
  return { v: CANVAS_CONTENT_VERSION, styles: "", boards: [{ ...FIRST_BOARD }] };
}

/** Boards of HTML placed on one canvas, each holding anything visual. */
export const canvasPageKind: PageKindAdapter = {
  kind: PAGE_KIND.canvas,
  maxBytes: CANVAS_LIMITS.contentMaxBytes,
  emptyContent,
  parseContent(input) {
    const parsed = canvasContentSchema.safeParse(input);
    if (!parsed.success) return { ok: false, issues: parsed.error.issues };
    return { ok: true, content: parsed.data };
  },
  readStored(raw) {
    const parsed = storedCanvasContentSchema.safeParse(raw);
    return parsed.success ? parsed.data : emptyContent();
  },
  extractText(content: CanvasContent) {
    return content.boards
      .map((board) => [board.title, htmlText(board.html)].filter((part) => part !== ""))
      .map((parts) => parts.join(TEXT_JOIN))
      .join(TEXT_JOIN);
  },
  outline(content: CanvasContent) {
    return content.boards.map(({ id, title, x, y, w, h, html }) => ({
      id,
      title,
      level: BOARD_LEVEL,
      charCount: html.length,
      frame: { x, y, w, h },
    }));
  },
  sections(content: CanvasContent) {
    return content.boards.map((board) => ({
      id: board.id,
      title: board.title,
      text: htmlText(board.html),
    }));
  },
  fileIds: () => [],
  mentions: () => [],
};
