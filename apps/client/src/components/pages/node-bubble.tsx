"use client";

import { type Editor, findParentNode } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { BubbleMenu } from "@tiptap/react/menus";
import type { ReactNode } from "react";

const MENU_OFFSET_PX = 8;

function nodePos(editor: Editor, name: string): number | null {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection) {
    return selection.node.type.name === name ? selection.from : null;
  }
  return findParentNode((node) => node.type.name === name)(selection)?.pos ?? null;
}

function nodeBox(editor: Editor, name: string) {
  const pos = nodePos(editor, name);
  if (pos === null) return null;
  const element = editor.view.nodeDOM(pos);
  if (!(element instanceof HTMLElement)) return null;
  return { getBoundingClientRect: () => element.getBoundingClientRect() };
}

export interface NodeBubbleProps {
  readonly editor: Editor;
  /** The node the bar belongs to; it shows while the caret is in it or it is selected. */
  readonly node: string;
  readonly label: string;
  readonly children: ReactNode;
}

/** A small toolbar floating above one block while it is being edited. */
export function NodeBubble({ editor, node, label, children }: NodeBubbleProps) {
  return (
    <BubbleMenu
      aria-label={label}
      className="flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
      editor={editor}
      getReferencedVirtualElement={() => nodeBox(editor, node)}
      options={{ placement: "top-start", offset: MENU_OFFSET_PX, flip: true, shift: true }}
      pluginKey={`${node}Menu`}
      role="toolbar"
      shouldShow={({ editor: current }) => current.isEditable && nodePos(current, node) !== null}
    >
      {children}
    </BubbleMenu>
  );
}
