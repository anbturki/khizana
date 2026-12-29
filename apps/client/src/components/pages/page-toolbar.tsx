"use client";

import { Button, Separator, Toggle } from "@anbase/components";
import { CONTROL_HEIGHT_CLASSES, CONTROL_SQUARE_CLASSES } from "@anbase/ui";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useTranslations } from "next-intl";
import type { BlockUploadState } from "./block-upload";
import { ToolbarBlockKind } from "./toolbar-block-kind";
import { ToolbarInsertFile, ToolbarMention } from "./toolbar-insert";
import { ToolbarLink } from "./toolbar-link";
import { ToolbarTextStyle } from "./toolbar-text-style";
import {
  BLOCK_TOOLS,
  currentBlockKind,
  HISTORY_TOOLS,
  MARK_TOOLS,
  type ToggleTool,
} from "./toolbar-tools";

// 44px touch targets on phones, the design's 32px from md up.
const TOOL_SIZE = `${CONTROL_SQUARE_CLASSES.sm} shrink-0 px-0`;
const TOOL_HEIGHT = `${CONTROL_HEIGHT_CLASSES.sm} shrink-0`;

function toolbarState(editor: Editor) {
  const pressed = (tools: readonly ToggleTool[]) => tools.map((tool) => tool.isActive(editor));
  return {
    canRun: HISTORY_TOOLS.map((tool) => tool.canRun(editor)),
    marks: pressed(MARK_TOOLS),
    blocks: pressed(BLOCK_TOOLS),
    link: editor.isActive("link"),
    kind: currentBlockKind(editor),
  };
}

function ToggleTools({
  editor,
  tools,
  pressed,
}: {
  editor: Editor;
  tools: readonly ToggleTool[];
  pressed: readonly boolean[];
}) {
  const t = useTranslations("pages");
  return tools.map((tool, index) => (
    <Toggle
      aria-label={t(`tools.${tool.id}`)}
      className={TOOL_SIZE}
      key={tool.id}
      onPressedChange={() => tool.toggle(editor.chain().focus()).run()}
      pressed={pressed[index] ?? false}
      size="sm"
    >
      <tool.icon aria-hidden />
    </Toggle>
  ));
}

function ToolSeparator() {
  return <Separator className="mx-1 h-5 shrink-0" orientation="vertical" />;
}

export interface PageToolbarProps {
  readonly editor: Editor;
  readonly upload: BlockUploadState;
}

/** Formatting for the caret's text and block, shown only while editing. */
export function PageToolbar({ editor, upload }: PageToolbarProps) {
  const t = useTranslations("pages");
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => toolbarState(current),
  });

  return (
    <div
      aria-label={t("tools.label")}
      className="flex shrink-0 items-center gap-0.5 overflow-x-auto bg-well px-2 py-1 md:flex-wrap md:px-3"
      role="toolbar"
    >
      {HISTORY_TOOLS.map((tool, index) => (
        <Button
          aria-label={t(`tools.${tool.id}`)}
          className={TOOL_SIZE}
          disabled={!state.canRun[index]}
          key={tool.id}
          onClick={() => tool.run(editor.chain().focus()).run()}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <tool.icon aria-hidden />
        </Button>
      ))}
      <ToolSeparator />
      <ToolbarBlockKind className={TOOL_HEIGHT} current={state.kind} editor={editor} />
      <ToolSeparator />
      <ToggleTools editor={editor} pressed={state.marks} tools={MARK_TOOLS} />
      <ToolbarTextStyle className={TOOL_SIZE} editor={editor} />
      <ToolbarLink active={state.link} className={TOOL_SIZE} editor={editor} />
      <ToolSeparator />
      <ToggleTools editor={editor} pressed={state.blocks} tools={BLOCK_TOOLS} />
      <ToolSeparator />
      <ToolbarInsertFile className={TOOL_SIZE} upload={upload} />
      <ToolbarMention className={TOOL_SIZE} editor={editor} />
    </div>
  );
}
