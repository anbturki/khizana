"use client";

import type { Editor } from "@tiptap/core";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { GripVertical, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";

const SLASH = "/";
const MOVE_EFFECT = "move";

interface HoveredBlock {
  readonly node: ProseNode;
  readonly pos: number;
}

/** Starts a new line under `block` with `/` typed, so the block picker opens there. */
function addBlockAfter(editor: Editor, block: HoveredBlock) {
  const at = block.pos + block.node.nodeSize;
  editor
    .chain()
    .insertContentAt(at, { type: "paragraph", content: [{ type: "text", text: SLASH }] })
    .focus(at + 1 + SLASH.length)
    .run();
}

/**
 * Beside the block under the pointer: a grip that drags the whole block, and a button that adds
 * one under it. A moved block keeps its id, so references to it survive the move.
 */
export function BlockDragHandle({ editor }: { editor: Editor }) {
  const t = useTranslations("pages");
  const hovered = useRef<HoveredBlock | null>(null);

  return (
    <DragHandle
      className="hidden items-center gap-0.5 pe-1 md:flex"
      editor={editor}
      onElementDragStart={(event) => {
        // A move, never a copy, so the editor keeps the block's id instead of issuing a new one.
        if (event.dataTransfer !== null) event.dataTransfer.effectAllowed = MOVE_EFFECT;
      }}
      onNodeChange={({ node, pos }) => {
        hovered.current = node === null ? null : { node, pos };
      }}
    >
      <button
        aria-label={t("addBlock")}
        className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        onClick={() => {
          if (hovered.current !== null) addBlockAfter(editor, hovered.current);
        }}
        type="button"
      >
        <Plus aria-hidden className="size-4" />
      </button>
      <span
        className="flex size-6 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        title={t("dragHandle")}
      >
        <GripVertical aria-hidden className="size-4" />
      </span>
    </DragHandle>
  );
}
