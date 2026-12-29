import { type Editor, Extension } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, type Selection, TextSelection } from "@tiptap/pm/state";
import { blockStart, moveBlock } from "./block-move";

export const BLOCK_MOVE_STEPS = { up: -1, down: 1 } as const;
type BlockMoveStep = (typeof BLOCK_MOVE_STEPS)[keyof typeof BLOCK_MOVE_STEPS];

function selectionAt(
  doc: ProseNode,
  selection: Selection,
  oldStart: number,
  newStart: number,
): Selection {
  if (selection instanceof NodeSelection) return NodeSelection.create(doc, newStart);
  const shift = newStart - oldStart;
  return TextSelection.create(doc, selection.anchor + shift, selection.head + shift);
}

/** Moves the top-level block holding the selection one place up or down; false when it cannot. */
export function moveSelectedBlock(editor: Editor, step: BlockMoveStep): boolean {
  if (!editor.isEditable) return false;
  const { state } = editor;
  const { selection } = state;
  const from = selection.$from.index(0);
  if (selection.$to.index(0) !== from) return false;
  // moveBlock lands a block before the one at the target index, so one step down skips two.
  const to = step === BLOCK_MOVE_STEPS.down ? from + 2 : from - 1;
  const tr = moveBlock(state, from, to);
  if (tr === null) return false;
  const landing = to > from ? to - 1 : to;
  const moved = selectionAt(
    tr.doc,
    selection,
    blockStart(state.doc, from),
    blockStart(tr.doc, landing),
  );
  editor.view.dispatch(tr.setSelection(moved).scrollIntoView());
  return true;
}

/** The keyboard way to reorder blocks, beside the drag handle a pointer uses. */
export const BlockMoveKeys = Extension.create({
  name: "blockMoveKeys",

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-ArrowUp": ({ editor }) => moveSelectedBlock(editor, BLOCK_MOVE_STEPS.up),
      "Mod-Shift-ArrowDown": ({ editor }) => moveSelectedBlock(editor, BLOCK_MOVE_STEPS.down),
    };
  },
});
