import type { Node as ProseNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** Where the top-level block at `index` starts in `doc`. */
export function blockStart(doc: ProseNode, index: number): number {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  return pos;
}

/**
 * Moves the top-level block at `from` so it lands before the block now at `to`; `to` equal to the
 * block count drops it at the end. Null when the move changes nothing.
 */
export function moveBlock(state: EditorState, from: number, to: number): Transaction | null {
  const { doc } = state;
  const lastSlot = doc.childCount;
  const outOfRange = from < 0 || from >= lastSlot || to < 0 || to > lastSlot;
  if (outOfRange || to === from || to === from + 1) return null;
  const block = doc.child(from);
  const start = blockStart(doc, from);
  const tr = state.tr.delete(start, start + block.nodeSize);
  const landing = to > from ? to - 1 : to;
  return tr.insert(blockStart(tr.doc, landing), block);
}
