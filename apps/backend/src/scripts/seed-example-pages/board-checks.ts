import { type CanvasContent, canvasContentSchema } from "@khizana/shared/host";
import {
  CANVAS_EDIT_KINDS,
  type CanvasEdit,
} from "../../modules/pages/application/canvas-edit-schema";
import type { ExamplePage, ExampleSpace } from "./example-types";

// The viewer frame runs no scripts and loads nothing, so markup that needs either would show
// broken; examples must be static and self-contained.
const FORBIDDEN_MARKUP = [
  { what: "a script tag", pattern: /<script\b/i },
  { what: "an event handler attribute", pattern: /\son[a-z]+\s*=/i },
  { what: "an embedded frame or object", pattern: /<(?:iframe|object|embed|link|base|form)\b/i },
  { what: "an external URL", pattern: /(?:https?:)?\/\/[a-z0-9]/i },
  { what: "a stylesheet import", pattern: /@import\b/i },
  { what: "a non-data url()", pattern: /url\(\s*['"]?(?!data:|#)/i },
] as const;

function requireStaticMarkup(where: string, markup: string): void {
  const found = FORBIDDEN_MARKUP.find(({ pattern }) => pattern.test(markup));
  if (found !== undefined) throw new Error(`${where} contains ${found.what}.`);
}

/** The markup an edit writes, so a later save is held to the same rule as the first. */
function markupOf(edit: CanvasEdit): string {
  switch (edit.kind) {
    case CANVAS_EDIT_KINDS.patch:
      return edit.replace;
    case CANVAS_EDIT_KINDS.setBoard:
      return edit.html ?? "";
    case CANVAS_EDIT_KINDS.addBoard:
      return edit.board.html;
    case CANVAS_EDIT_KINDS.removeBoard:
    case CANVAS_EDIT_KINDS.reorder:
    case CANVAS_EDIT_KINDS.setNotes:
    case CANVAS_EDIT_KINDS.setLinks:
      return "";
  }
}

function checkedContent(page: ExamplePage): CanvasContent {
  const { key, content } = page;
  if (content === undefined) throw new Error(`Example canvas "${key}" has no boards.`);
  const parsed = canvasContentSchema.safeParse(content);
  if (!parsed.success) {
    throw new Error(`Example canvas "${key}" breaks the canvas limits: ${parsed.error.message}`);
  }
  requireStaticMarkup(`Example "${key}" styles`, parsed.data.styles);
  for (const board of parsed.data.boards) {
    requireStaticMarkup(`Example "${key}" board ${board.id}`, board.html);
  }
  for (const edit of (page.canvasRevisions ?? []).flat()) {
    requireStaticMarkup(`Example "${key}" revision`, markupOf(edit));
  }
  return parsed.data;
}

/** Every canvas example, checked before anything is written so a bad one stops the run. */
export function checkedCanvasContents(
  examples: readonly ExampleSpace[],
): Map<string, CanvasContent> {
  const checked = new Map<string, CanvasContent>();
  for (const space of examples) {
    for (const page of space.pages.canvas ?? []) {
      checked.set(page.key, checkedContent(page));
    }
  }
  return checked;
}
