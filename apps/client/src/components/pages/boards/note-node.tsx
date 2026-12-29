"use client";

import { cn } from "@anbase/ui";
import { CANVAS_LIMITS, type CanvasNote } from "@khizana/shared/host";
import { type Node, type NodeProps, NodeResizer } from "@xyflow/react";
import { memo, useEffect, useRef } from "react";
import { NOTE_SWATCHES } from "@/features/pages/note-colors";
import { useCanvasNodeContext } from "./board-frames";

export const NOTE_NODE_TYPE = "note";

export interface NoteNodeData extends Record<string, unknown> {
  readonly note: CanvasNote;
  readonly editable: boolean;
  readonly label: string;
  readonly placeholder: string;
  /** Open for typing: just placed, or double-clicked. */
  readonly typing: boolean;
}

export type NoteFlowNode = Node<NoteNodeData, typeof NOTE_NODE_TYPE>;

const NOTE_CLASS =
  "size-full overflow-hidden whitespace-pre-wrap rounded-md px-3 py-2.5 text-[13px] leading-snug shadow-[0_2px_8px_rgb(29_28_26/0.16)]";

function NoteNodeView({ data, selected }: NodeProps<NoteFlowNode>) {
  const { note, editable } = data;
  const { checkpoint, writeNote, stopTyping } = useCanvasNodeContext();
  const typing = data.typing && editable;
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (typing) field.current?.focus();
  }, [typing]);
  const swatch = NOTE_SWATCHES[note.color];
  const colours = { backgroundColor: swatch.paper, color: swatch.ink };

  return (
    <div className={cn("size-full rounded-md", selected && "outline-2 outline-primary")}>
      {editable ? (
        <NodeResizer
          color="var(--primary)"
          isVisible={selected && !typing}
          maxHeight={CANVAS_LIMITS.maxFrame}
          maxWidth={CANVAS_LIMITS.maxFrame}
          minHeight={CANVAS_LIMITS.minFrame}
          minWidth={CANVAS_LIMITS.minFrame}
          onResizeStart={checkpoint}
        />
      ) : null}
      {typing ? (
        <textarea
          aria-label={data.label}
          className={cn(NOTE_CLASS, "nodrag nopan nowheel resize-none border-0 outline-none")}
          defaultValue={note.text}
          maxLength={CANVAS_LIMITS.noteTextChars}
          onBlur={(event) => {
            stopTyping();
            if (event.target.value !== note.text) writeNote(note.id, event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.blur();
          }}
          placeholder={data.placeholder}
          ref={field}
          style={colours}
        />
      ) : (
        <div aria-label={data.label} className={NOTE_CLASS} role="note" style={colours}>
          {note.text === "" ? <span className="opacity-60">{data.placeholder}</span> : note.text}
        </div>
      )}
    </div>
  );
}

export const NoteNode = memo(NoteNodeView);
