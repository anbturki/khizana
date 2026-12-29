import { z } from "zod";
import { BLOCK_ID_PATTERN, PAGE_KIND, type PageKind } from "./pages";

/** The fields a page body travels in: a doc page uses `doc`, every other kind `content`. */
export const PAGE_BODY_FIELDS = ["doc", "content"] as const;
export type PageBodyField = (typeof PAGE_BODY_FIELDS)[number];
export const PAGE_BODY_FIELD = {
  doc: "doc",
  content: "content",
} as const satisfies Record<PageBodyField, PageBodyField>;

export function bodyFieldOf(kind: PageKind): PageBodyField {
  return kind === PAGE_KIND.doc ? PAGE_BODY_FIELD.doc : PAGE_BODY_FIELD.content;
}

/** Bounds on a canvas page: boards of HTML placed on one canvas, sharing one stylesheet. */
export const CANVAS_LIMITS = {
  boards: 40,
  boardHtmlChars: 200_000,
  stylesChars: 100_000,
  contentMaxBytes: 2_097_152,
  boardTitleChars: 200,
  minFrame: 40,
  maxFrame: 8_000,
  maxOffset: 100_000,
  notes: 50,
  noteTextChars: 1_000,
  links: 100,
  linkLabelChars: 120,
} as const;

/** The colours a sticky note may take; each client maps them to its own palette. */
export const NOTE_COLORS = ["yellow", "pink", "blue", "green", "violet"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export const CANVAS_CONTENT_VERSION = 1;

/** Names the shared stylesheet wherever a read or an edit of a canvas takes a board id. */
export const STYLES_TARGET = "styles";

/** Bounds on one bounded read of a board and on one batch of canvas edits. */
export const CANVAS_EDIT_LIMITS = {
  opsPerCall: 50,
  readDefaultChars: 4_000,
  readMaxChars: 20_000,
} as const;

const offset = z.number().min(-CANVAS_LIMITS.maxOffset).max(CANVAS_LIMITS.maxOffset);
const frame = z.number().min(CANVAS_LIMITS.minFrame).max(CANVAS_LIMITS.maxFrame);

const boardSchema = z
  .object({
    id: z.string().regex(BLOCK_ID_PATTERN),
    title: z.string().max(CANVAS_LIMITS.boardTitleChars),
    x: offset,
    y: offset,
    w: frame,
    h: frame,
    html: z.string().max(CANVAS_LIMITS.boardHtmlChars),
  })
  .strict();

const itemId = z.string().regex(BLOCK_ID_PATTERN);

/** A sticky note on the canvas, outside every board; plain text, never markup. */
export const canvasNoteSchema = z
  .object({
    id: itemId,
    x: offset,
    y: offset,
    w: frame,
    h: frame,
    text: z.string().max(CANVAS_LIMITS.noteTextChars),
    color: z.enum(NOTE_COLORS),
  })
  .strict();

/** A flow arrow from one board to another, followed by play mode. */
export const canvasLinkSchema = z
  .object({
    id: itemId,
    from: itemId,
    to: itemId,
    label: z.string().max(CANVAS_LIMITS.linkLabelChars),
  })
  .strict();

function checkUniqueIds(ids: readonly string[], path: string, ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id))
      ctx.addIssue({ code: "custom", path: [path], message: `Id ${id} is used twice.` });
    seen.add(id);
  }
}

interface LinkedContent {
  readonly boards: readonly { readonly id: string }[];
  readonly links?: readonly CanvasLink[];
}

function checkLinkEnds(content: LinkedContent, ctx: z.RefinementCtx) {
  const boards = new Set(content.boards.map((board) => board.id));
  for (const link of content.links ?? []) {
    const known = boards.has(link.from) && boards.has(link.to);
    if (!known || link.from === link.to) {
      const message = `Link ${link.id} must join two different boards of this page.`;
      ctx.addIssue({ code: "custom", path: ["links"], message });
    }
  }
}

/**
 * Boards of untrusted HTML: stored as sent and only ever shown in a sandboxed frame, so the
 * checks are shape and size, never a rewrite of the markup. Boards and notes share one id space,
 * since both are items on the same stage.
 */
export const canvasContentSchema = z
  .object({
    v: z.literal(CANVAS_CONTENT_VERSION),
    styles: z.string().max(CANVAS_LIMITS.stylesChars),
    boards: z.array(boardSchema).min(1).max(CANVAS_LIMITS.boards),
    notes: z.array(canvasNoteSchema).max(CANVAS_LIMITS.notes).optional(),
    links: z.array(canvasLinkSchema).max(CANVAS_LIMITS.links).optional(),
  })
  .strict()
  .superRefine((content, ctx) => {
    const stageIds = [...content.boards, ...(content.notes ?? [])].map((item) => item.id);
    checkUniqueIds(stageIds, "boards", ctx);
    checkUniqueIds(
      (content.links ?? []).map((link) => link.id),
      "links",
      ctx,
    );
    checkLinkEnds(content, ctx);
  });

/** A stored body read back without the write-time limits, so an older body still opens. */
export const storedCanvasContentSchema = z.object({
  v: z.literal(CANVAS_CONTENT_VERSION),
  styles: z.string(),
  boards: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
      html: z.string(),
    }),
  ),
  notes: z
    .array(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        w: z.number(),
        h: z.number(),
        text: z.string(),
        color: z.enum(NOTE_COLORS).catch(NOTE_COLORS[0]),
      }),
    )
    .optional(),
  links: z
    .array(z.object({ id: z.string(), from: z.string(), to: z.string(), label: z.string() }))
    .optional(),
});

export type CanvasContent = z.infer<typeof canvasContentSchema>;
export type Board = CanvasContent["boards"][number];
export type CanvasNote = z.infer<typeof canvasNoteSchema>;
export type CanvasLink = z.infer<typeof canvasLinkSchema>;
export type CanvasLimits = typeof CANVAS_LIMITS;
