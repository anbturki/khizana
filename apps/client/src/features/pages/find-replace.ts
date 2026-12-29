import { type Editor, Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface TextMatch {
  readonly from: number;
  readonly to: number;
}

export interface FindState {
  readonly query: string;
  /** Index into `matches` of the match the bar is on. */
  readonly current: number;
  readonly matches: readonly TextMatch[];
}

interface FindMeta {
  readonly query?: string;
  readonly current?: number;
}

// Every inline leaf (a mention, a date, a break) reads as one character, so an offset in a text
// block's text is an offset in its positions too.
const LEAF_PLACEHOLDER = "￼";
const MATCH_CLASS = "find-match";
const CURRENT_CLASS = "find-match find-match-current";
const FIND_SHORTCUT = "Mod-f";
const EMPTY: FindState = { query: "", current: 0, matches: [] };
const findKey = new PluginKey<FindState>("findReplace");

/** Every case-insensitive occurrence of `query` inside one text block, in document order. */
export function findMatches(doc: ProseMirrorNode, query: string): TextMatch[] {
  if (query === "") return [];
  const wanted = query.toLowerCase();
  const matches: TextMatch[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, undefined, LEAF_PLACEHOLDER).toLowerCase();
    for (
      let index = text.indexOf(wanted);
      index !== -1;
      index = text.indexOf(wanted, index + wanted.length)
    ) {
      const from = pos + 1 + index;
      matches.push({ from, to: from + wanted.length });
    }
    return false;
  });
  return matches;
}

function findMeta(value: unknown): FindMeta | null {
  if (typeof value !== "object" || value === null) return null;
  const query = "query" in value && typeof value.query === "string" ? value.query : undefined;
  const current =
    "current" in value && typeof value.current === "number" ? value.current : undefined;
  return { query, current };
}

function wrapIndex(index: number, count: number): number {
  return count === 0 ? 0 : (index + count) % count;
}

export function findState(state: EditorState): FindState {
  return findKey.getState(state) ?? EMPTY;
}

export function setFindQuery(editor: Editor, query: string): void {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { query, current: 0 } satisfies FindMeta));
}

/** Moves to the next (1) or previous (-1) match, selects it and scrolls it into view. */
export function stepFind(editor: Editor, step: number): void {
  const { matches, current } = findState(editor.state);
  const next = wrapIndex(current + step, matches.length);
  const match = matches[next];
  if (match === undefined) return;
  const { tr, doc } = editor.state;
  const selection = TextSelection.create(doc, match.from, match.to);
  editor.view.dispatch(
    tr.setSelection(selection).scrollIntoView().setMeta(findKey, { current: next }),
  );
}

export function replaceCurrent(editor: Editor, replacement: string): void {
  const { matches, current } = findState(editor.state);
  const match = matches[current];
  if (match === undefined) return;
  editor.view.dispatch(editor.state.tr.insertText(replacement, match.from, match.to));
}

export function replaceAll(editor: Editor, replacement: string): void {
  const { tr } = editor.state;
  for (const match of [...findState(editor.state).matches].reverse()) {
    tr.insertText(replacement, match.from, match.to);
  }
  if (tr.docChanged) editor.view.dispatch(tr);
}

function decorations(state: EditorState): DecorationSet {
  const { matches, current } = findState(state);
  const marks = matches.map((match, index) =>
    Decoration.inline(match.from, match.to, {
      class: index === current ? CURRENT_CLASS : MATCH_CLASS,
    }),
  );
  return DecorationSet.create(state.doc, marks);
}

/** Find and replace for the page body: matches are decorations, never part of the saved body. */
export const FindReplace = Extension.create<{ onFind: (() => void) | null }>({
  name: "findReplace",

  addOptions() {
    return { onFind: null };
  },

  addKeyboardShortcuts() {
    return {
      [FIND_SHORTCUT]: () => {
        const { onFind } = this.options;
        if (onFind === null || !this.editor.isEditable) return false;
        onFind();
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, previous) {
            const meta = findMeta(tr.getMeta(findKey));
            if (meta === null && !tr.docChanged) return previous;
            const query = meta?.query ?? previous.query;
            const matches = findMatches(tr.doc, query);
            const current = Math.min(
              meta?.current ?? previous.current,
              Math.max(matches.length - 1, 0),
            );
            return { query, current, matches };
          },
        },
        props: { decorations },
      }),
    ];
  },
});
