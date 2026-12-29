import type { EditorState } from "@tiptap/pm/state";
import type { SlashItem } from "./blocks";

const SLASH_PATTERN = /^\/([\p{L}\p{N} ]{0,32})$/u;
const PARAGRAPH = "paragraph";

export interface SlashQuery {
  readonly text: string;
  /** The `/query` text, removed before the chosen block is applied. */
  readonly from: number;
  readonly to: number;
}

/** The open slash command, when the cursor sits in a paragraph that holds only `/` and a query. */
export function slashQuery(state: EditorState): SlashQuery | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if ($from.parent.type.name !== PARAGRAPH) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const match = SLASH_PATTERN.exec(before);
  if (match === null) return null;
  return { text: (match[1] ?? "").trim().toLowerCase(), from: $from.start(), to: $from.pos };
}

const MENTION_PATTERN = /(?:^|\s)@([\p{L}\p{N} -]{0,32})$/u;
const SIGIL_CHARS = 1;
// An earlier mention counts as one character, so it can never read as part of a new query.
const LEAF_PLACEHOLDER = "\ufffc";

/** The open `@` mention, typed at a word start in any text block, up to the cursor. */
export function mentionQuery(state: EditorState): SlashQuery | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, LEAF_PLACEHOLDER);
  const match = MENTION_PATTERN.exec(before);
  if (match === null) return null;
  const query = match[1] ?? "";
  const from = $from.pos - query.length - SIGIL_CHARS;
  return { text: query.trim().toLowerCase(), from, to: $from.pos };
}

// A colon at a word start followed by at least one name character, so times and labels never open it.
const EMOJI_PATTERN = /(?:^|\s):([a-z0-9_+-]{1,32})$/;

/** The open `:emoji` query, typed at a word start in any text block, up to the cursor. */
export function emojiQuery(state: EditorState): SlashQuery | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code === true) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, LEAF_PLACEHOLDER);
  const match = EMOJI_PATTERN.exec(before);
  if (match === null) return null;
  const query = match[1] ?? "";
  return { text: query, from: $from.pos - query.length - SIGIL_CHARS, to: $from.pos };
}

const WORD_BREAK = /\s+/;

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(WORD_BREAK)
    .filter((word) => word !== "");
}

/** Items where every word of the query starts a word of the label or keywords. */
export function matchSlashItems(
  items: readonly SlashItem[],
  query: string,
  labelOf: (item: SlashItem) => string,
): SlashItem[] {
  const wanted = wordsOf(query);
  return items.filter((item) => {
    const words = wordsOf([labelOf(item), ...item.keywords].join(" "));
    return wanted.every((part) => words.some((word) => word.startsWith(part)));
  });
}
