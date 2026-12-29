import type { Board, CanvasContent } from "@khizana/shared/host";

export const BOARD_STEPS = ["up", "down"] as const;
export type BoardStep = (typeof BOARD_STEPS)[number];
const STEP_OFFSET = { up: -1, down: 1 } as const satisfies Record<BoardStep, number>;

export const BOARD_PRESET_NAMES = ["desktop", "tablet", "mobile"] as const;
export type BoardPresetName = (typeof BOARD_PRESET_NAMES)[number];
export const BOARD_PRESETS = {
  desktop: { w: 1440, h: 900 },
  tablet: { w: 820, h: 1180 },
  mobile: { w: 390, h: 844 },
} as const satisfies Record<BoardPresetName, Pick<Board, "w" | "h">>;

/** Space left between boards the editor places side by side. */
export const BOARD_GAP = 160;

export type BoardChange = Partial<Pick<Board, "title" | "x" | "y" | "w" | "h" | "html">>;

function unusedBoardId(content: CanvasContent): string {
  const taken = new Set([...content.boards, ...(content.notes ?? [])].map((item) => item.id));
  let id = crypto.randomUUID();
  while (taken.has(id)) id = crypto.randomUUID();
  return id;
}

/** A board's title for display; an untitled board shows `fallback`. */
export function boardName(board: Pick<Board, "title">, fallback: string): string {
  return board.title === "" ? fallback : board.title;
}

/** The board the URL names, or the first when it names none the page has. */
export function selectedBoard(content: CanvasContent, boardId: string | null): Board | undefined {
  return content.boards.find((board) => board.id === boardId) ?? content.boards[0];
}

function rightOfAll(content: CanvasContent): Pick<Board, "x" | "y"> {
  const right = Math.max(...content.boards.map((board) => board.x + board.w));
  const top = Math.min(...content.boards.map((board) => board.y));
  return { x: right + BOARD_GAP, y: top };
}

/** A blank board `size` big, to the right of every other board. */
export function addBoard(
  content: CanvasContent,
  size: Pick<Board, "w" | "h">,
  title: string,
): CanvasContent {
  const board: Board = {
    id: unusedBoardId(content),
    title,
    ...rightOfAll(content),
    w: size.w,
    h: size.h,
    html: "",
  };
  return { ...content, boards: [...content.boards, board] };
}

/** A copy of `boardId` with a new id, to the right of every other board. */
export function duplicateBoard(content: CanvasContent, boardId: string, title: string) {
  const source = content.boards.find((board) => board.id === boardId);
  if (source === undefined) return content;
  const copy: Board = { ...source, ...rightOfAll(content), id: unusedBoardId(content), title };
  return { ...content, boards: [...content.boards, copy] };
}

/** The board gone, and every link that started or ended on it. */
export function removeBoard(content: CanvasContent, boardId: string): CanvasContent {
  const boards = content.boards.filter((board) => board.id !== boardId);
  const links = content.links?.filter((link) => link.from !== boardId && link.to !== boardId);
  return { ...content, boards, links };
}

export function changeBoard(
  content: CanvasContent,
  boardId: string,
  change: BoardChange,
): CanvasContent {
  const boards = content.boards.map((board) =>
    board.id === boardId ? { ...board, ...change } : board,
  );
  return { ...content, boards };
}

/** The boards with `boardId` moved to `index`; null when it is already there or unknown. */
export function moveBoardTo(
  content: CanvasContent,
  boardId: string,
  index: number,
): CanvasContent | null {
  const from = content.boards.findIndex((board) => board.id === boardId);
  const moving = content.boards[from];
  if (moving === undefined || from === index || index < 0 || index >= content.boards.length) {
    return null;
  }
  const boards = content.boards.filter((board) => board.id !== boardId);
  boards.splice(index, 0, moving);
  return { ...content, boards };
}

/** The board one place up or down; null at either end. */
export function moveBoard(
  content: CanvasContent,
  boardId: string,
  step: BoardStep,
): CanvasContent | null {
  const from = content.boards.findIndex((board) => board.id === boardId);
  return moveBoardTo(content, boardId, from + STEP_OFFSET[step]);
}

function stacked(content: CanvasContent): boolean {
  const origins = new Set(content.boards.map((board) => `${board.x},${board.y}`));
  return origins.size < content.boards.length;
}

/**
 * Boards that share an origin (older pages added every board at 0,0) laid out in a row, in
 * order, so none hides another. Any other layout is returned as it is.
 */
export function spreadStacked(content: CanvasContent): CanvasContent {
  if (!stacked(content)) return content;
  let x = 0;
  const boards = content.boards.map((board) => {
    const placed = { ...board, x, y: 0 };
    x += board.w + BOARD_GAP;
    return placed;
  });
  return { ...content, boards };
}
