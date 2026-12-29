import { z } from "zod";
import type { BlockType } from "./blocks";
import { MAX_DOC_DEPTH, PAGE_LIMITS, type PageDoc } from "./pages";

const CALLOUT = "callout" satisfies BlockType;
const IMAGE = "image" satisfies BlockType;

/** A callout's tone, each one GitHub alert syntax can spell. */
export const CALLOUT_TONES = ["info", "warning", "success", "danger"] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];
export const CALLOUT_TONE_ATTR = "tone";
export const DEFAULT_CALLOUT_TONE: CalloutTone = "info";

/** How wide an image is drawn in the page column. */
export const IMAGE_SIZES = ["small", "medium", "full"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];
export const IMAGE_SIZE_ATTR = "size";
export const IMAGE_CAPTION_ATTR = "caption";

/** Theme tones a text colour or a highlight is drawn in; the theme owns the actual colours. */
export const TEXT_TONES = ["slate", "teal", "indigo", "amber", "olive", "rose"] as const;
export type TextTone = (typeof TEXT_TONES)[number];
export const TONE_ATTR = "tone";
export const TONE_MARKS = { textColor: "textColor", highlight: "highlight" } as const;
const TONE_MARK_NAMES: readonly string[] = Object.values(TONE_MARKS);

/** An inline calendar date, stored as an ISO day and shown in the reader's locale. */
export const DATE_NODE = "date";
export const DATE_ATTR = "date";
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A block that lists the page's headings, built when it is drawn; it stores nothing else. */
export const TABLE_OF_CONTENTS_NODE = "tableOfContents" satisfies BlockType;

export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

const nodeShape = z.object({
  type: z.string().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
  content: z.array(z.unknown()).optional(),
  marks: z
    .array(z.object({ type: z.string(), attrs: z.record(z.string(), z.unknown()).optional() }))
    .optional(),
});
type NodeShape = z.infer<typeof nodeShape>;

function oneOf(values: readonly string[], value: unknown): boolean {
  return value === undefined || value === null || values.some((allowed) => allowed === value);
}

function isCaption(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  return typeof value === "string" && value.length <= PAGE_LIMITS.captionChars;
}

function attrProblems({ type, attrs = {} }: NodeShape): string[] {
  const problems: string[] = [];
  if (type === CALLOUT && !oneOf(CALLOUT_TONES, attrs[CALLOUT_TONE_ATTR])) {
    problems.push(`A callout tone is one of ${CALLOUT_TONES.join(", ")}.`);
  }
  if (type === IMAGE && !oneOf(IMAGE_SIZES, attrs[IMAGE_SIZE_ATTR])) {
    problems.push(`An image size is one of ${IMAGE_SIZES.join(", ")}.`);
  }
  if (type === IMAGE && !isCaption(attrs[IMAGE_CAPTION_ATTR])) {
    problems.push(`An image caption is text of at most ${PAGE_LIMITS.captionChars} characters.`);
  }
  if (type === DATE_NODE && !isIsoDay(attrs[DATE_ATTR])) {
    problems.push("A date names a calendar day as YYYY-MM-DD.");
  }
  return problems;
}

function markProblems({ marks = [] }: NodeShape): string[] {
  const toned = marks.filter((mark) => TONE_MARK_NAMES.includes(mark.type));
  if (toned.every((mark) => oneOf(TEXT_TONES, mark.attrs?.[TONE_ATTR]))) return [];
  return [`A text colour or highlight tone is one of ${TEXT_TONES.join(", ")}.`];
}

function collect(value: unknown, depth: number, problems: Set<string>): void {
  if (depth > MAX_DOC_DEPTH) return;
  const parsed = nodeShape.safeParse(value);
  if (!parsed.success) return;
  for (const problem of [...attrProblems(parsed.data), ...markProblems(parsed.data)]) {
    problems.add(problem);
  }
  for (const child of parsed.data.content ?? []) collect(child, depth + 1, problems);
}

/** What is wrong with the tones, sizes, captions and dates a body names; empty when nothing. */
export function formattingProblems(doc: PageDoc): string[] {
  const problems = new Set<string>();
  for (const block of doc.content) collect(block, 0, problems);
  return [...problems];
}
