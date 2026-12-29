import {
  CANVAS_LIMITS,
  type CanvasContent,
  type CanvasLink,
  type CanvasNote,
  NOTE_COLORS,
} from "@khizana/shared/host";

/** Anything placed on the stage: a board or a note. */
export interface StageBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type BoxChange = Partial<Pick<StageBox, "x" | "y" | "w" | "h">>;
export type NoteChange = Partial<Pick<CanvasNote, "text" | "color">> & BoxChange;

export const NOTE_SIZE = { w: 220, h: 140 } as const;

function unusedId(content: CanvasContent): string {
  const taken = new Set(stageBoxes(content).map((item) => item.id));
  for (const link of content.links ?? []) taken.add(link.id);
  let id = crypto.randomUUID();
  while (taken.has(id)) id = crypto.randomUUID();
  return id;
}

export function notesOf(content: CanvasContent): readonly CanvasNote[] {
  return content.notes ?? [];
}

export function linksOf(content: CanvasContent): readonly CanvasLink[] {
  return content.links ?? [];
}

export function stageBoxes(content: CanvasContent): readonly StageBox[] {
  return [...content.boards, ...notesOf(content)];
}

export function isNote(content: CanvasContent, id: string): boolean {
  return notesOf(content).some((note) => note.id === id);
}

export function canAddNote(content: CanvasContent): boolean {
  return notesOf(content).length < CANVAS_LIMITS.notes;
}

export function addNote(content: CanvasContent, at: { x: number; y: number }) {
  const note: CanvasNote = {
    id: unusedId(content),
    x: Math.round(at.x),
    y: Math.round(at.y),
    ...NOTE_SIZE,
    text: "",
    color: NOTE_COLORS[0],
  };
  return { content: { ...content, notes: [...notesOf(content), note] }, id: note.id };
}

export function changeNote(content: CanvasContent, noteId: string, change: NoteChange) {
  const notes = notesOf(content).map((note) =>
    note.id === noteId ? { ...note, ...change } : note,
  );
  return { ...content, notes };
}

/** One box moved or resized, whether it is a board or a note. */
export function changeBox(content: CanvasContent, id: string, change: BoxChange): CanvasContent {
  if (isNote(content, id)) return changeNote(content, id, change);
  const boards = content.boards.map((board) => (board.id === id ? { ...board, ...change } : board));
  return { ...content, boards };
}

/**
 * Boards, notes and links removed by id, with every link left without both ends. The last board
 * stays, since a canvas keeps one.
 */
export function removeItems(content: CanvasContent, ids: ReadonlySet<string>): CanvasContent {
  const remaining = content.boards.filter((board) => !ids.has(board.id));
  const boards = remaining.length > 0 ? remaining : content.boards;
  const kept = new Set(boards.map((board) => board.id));
  const joinsKept = (link: CanvasLink) => kept.has(link.from) && kept.has(link.to);
  return {
    ...content,
    boards,
    notes: notesOf(content).filter((note) => !ids.has(note.id)),
    links: linksOf(content).filter((link) => !ids.has(link.id) && joinsKept(link)),
  };
}

export function canAddLink(content: CanvasContent, from: string, to: string): boolean {
  const boards = new Set(content.boards.map((board) => board.id));
  const exists = linksOf(content).some((link) => link.from === from && link.to === to);
  const full = linksOf(content).length >= CANVAS_LIMITS.links;
  return from !== to && boards.has(from) && boards.has(to) && !exists && !full;
}

export function addLink(content: CanvasContent, from: string, to: string) {
  const link: CanvasLink = { id: unusedId(content), from, to, label: "" };
  return { content: { ...content, links: [...linksOf(content), link] }, id: link.id };
}

export function changeLinkLabel(content: CanvasContent, linkId: string, label: string) {
  const links = linksOf(content).map((link) => (link.id === linkId ? { ...link, label } : link));
  return { ...content, links };
}

/** The links leaving `boardId`, in the order they were drawn. */
export function linksFrom(links: readonly CanvasLink[], boardId: string): readonly CanvasLink[] {
  return links.filter((link) => link.from === boardId);
}
