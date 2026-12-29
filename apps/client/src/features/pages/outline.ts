import { HEADING_LEVELS, type HeadingLevel } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const HEADING = "heading";
const WORDS_PER_MINUTE = 200;
const WORD = /\S+/g;

export interface OutlineEntry {
  /** Where the heading starts in the document, to find its element. */
  readonly pos: number;
  readonly level: HeadingLevel;
  readonly text: string;
}

function isOutlineLevel(level: unknown): level is HeadingLevel {
  return HEADING_LEVELS.some((allowed) => allowed === level);
}

/** The body's headings in order, skipping empty ones. */
export function pageOutline(doc: ProseMirrorNode): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== HEADING) return true;
    const level: unknown = node.attrs.level;
    const text = node.textContent.trim();
    if (isOutlineLevel(level) && text !== "") entries.push({ pos, level, text });
    return false;
  });
  return entries;
}

export function headingElement(editor: Editor, entry: OutlineEntry): HTMLElement | null {
  const dom = editor.view.nodeDOM(entry.pos);
  return dom instanceof HTMLElement ? dom : null;
}

export interface TextStats {
  readonly words: number;
  readonly characters: number;
  /** Whole minutes to read: 0 for a body with no words, otherwise at least one. */
  readonly minutes: number;
}

/** Words, characters (spaces included) and reading time of the body's text. */
export function textStats(doc: ProseMirrorNode): TextStats {
  const text = doc.textBetween(0, doc.content.size, " ");
  const words = text.match(WORD)?.length ?? 0;
  const minutes = words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return { words, characters: [...text].length, minutes };
}
