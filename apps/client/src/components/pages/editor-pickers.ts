import type { EditorState } from "@tiptap/pm/state";
import { emojiQuery, mentionQuery, type SlashQuery, slashQuery } from "@/features/pages/slash";

export const PICKERS = {
  slash: "slash",
  mention: "mention",
  embed: "embed",
  emoji: "emoji",
} as const;
export type PickerKind = (typeof PICKERS)[keyof typeof PICKERS];

export interface OpenPicker {
  readonly kind: PickerKind;
  readonly query: SlashQuery;
}

// The embed picker filters by what is typed after the place it was opened, in the same line.
export function embedPicker(state: EditorState, anchor: number): OpenPicker | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  const inLine = anchor >= $from.start() && anchor <= $from.pos;
  if (!$from.parent.isTextblock || !inLine) return null;
  const text = state.doc.textBetween(anchor, $from.pos).trim().toLowerCase();
  return { kind: PICKERS.embed, query: { text, from: anchor, to: $from.pos } };
}

export function typedPicker(state: EditorState): OpenPicker | null {
  const slash = slashQuery(state);
  if (slash !== null) return { kind: PICKERS.slash, query: slash };
  const mention = mentionQuery(state);
  if (mention !== null) return { kind: PICKERS.mention, query: mention };
  const emoji = emojiQuery(state);
  if (emoji !== null) return { kind: PICKERS.emoji, query: emoji };
  return null;
}

export function samePicker(a: OpenPicker | null, b: OpenPicker | null): boolean {
  const sameQuery = a?.query.from === b?.query.from && a?.query.text === b?.query.text;
  return a?.kind === b?.kind && sameQuery && a?.query.to === b?.query.to;
}
