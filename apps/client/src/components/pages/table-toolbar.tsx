"use client";

import { Button, Toggle } from "@anbase/components";
import { CONTROL_SQUARE_CLASSES } from "@anbase/ui";
import { TABLE_NODES } from "@khizana/shared/host";
import { type ChainedCommands, type Editor, findParentNode } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Columns3,
  type LucideIcon,
  PanelTop,
  Rows3,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";

const TABLE_MENU_KEY = "tableMenu";
const TOOL_SIZE = `${CONTROL_SQUARE_CLASSES.sm} shrink-0 px-0`;
const MENU_OFFSET_PX = 8;

interface TableAction {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly run: (chain: ChainedCommands) => ChainedCommands;
}

const TABLE_ACTIONS: readonly TableAction[] = [
  { id: "addRow", icon: BetweenHorizontalEnd, run: (chain) => chain.addRowAfter() },
  { id: "deleteRow", icon: Rows3, run: (chain) => chain.deleteRow() },
  { id: "addColumn", icon: BetweenVerticalEnd, run: (chain) => chain.addColumnAfter() },
  { id: "deleteColumn", icon: Columns3, run: (chain) => chain.deleteColumn() },
];

const isTable = (node: { type: { name: string } }) => node.type.name === TABLE_NODES.table;

function currentTable(editor: Editor) {
  return findParentNode(isTable)(editor.state.selection) ?? null;
}

function hasHeaderRow(editor: Editor): boolean {
  const firstCell = currentTable(editor)?.node.firstChild?.firstChild;
  return firstCell?.type.name === TABLE_NODES.header;
}

function tableBox(editor: Editor) {
  const table = currentTable(editor);
  if (table === null) return null;
  const element = editor.view.nodeDOM(table.pos);
  if (!(element instanceof HTMLElement)) return null;
  return { getBoundingClientRect: () => element.getBoundingClientRect() };
}

/** Above the table the caret is in: add or remove a row or column, the header row, or the table. */
export function TableToolbar({ editor }: { editor: Editor }) {
  const t = useTranslations("pages.table");
  const header = useEditorState({
    editor,
    selector: ({ editor: current }) => hasHeaderRow(current),
  });

  return (
    <BubbleMenu
      aria-label={t("tools")}
      className="flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
      editor={editor}
      getReferencedVirtualElement={() => tableBox(editor)}
      options={{ placement: "top-start", offset: MENU_OFFSET_PX, flip: true, shift: true }}
      pluginKey={TABLE_MENU_KEY}
      role="toolbar"
      shouldShow={({ editor: current }) =>
        current.isEditable && current.isActive(TABLE_NODES.table)
      }
    >
      {TABLE_ACTIONS.map((action) => (
        <Button
          aria-label={t(action.id)}
          className={TOOL_SIZE}
          key={action.id}
          onClick={() => action.run(editor.chain().focus()).run()}
          size="icon-sm"
          title={t(action.id)}
          type="button"
          variant="ghost"
        >
          <action.icon aria-hidden />
        </Button>
      ))}
      <Toggle
        aria-label={t("headerRow")}
        className={TOOL_SIZE}
        onPressedChange={() => editor.chain().focus().toggleHeaderRow().run()}
        pressed={header}
        size="sm"
        title={t("headerRow")}
      >
        <PanelTop aria-hidden />
      </Toggle>
      <Button
        aria-label={t("deleteTable")}
        className={TOOL_SIZE}
        onClick={() => editor.chain().focus().deleteTable().run()}
        size="icon-sm"
        title={t("deleteTable")}
        type="button"
        variant="ghost"
      >
        <Trash2 aria-hidden />
      </Button>
    </BubbleMenu>
  );
}
