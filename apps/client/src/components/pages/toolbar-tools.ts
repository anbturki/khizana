import type { ChainedCommands, Editor } from "@tiptap/core";
import {
  Bold,
  Code,
  Italic,
  List,
  ListChecks,
  type LucideIcon,
  Quote,
  Redo2,
  Subscript,
  Superscript,
  Underline,
  Undo2,
} from "lucide-react";

/** A pressed-or-not formatting button; `id` is also its message key under `pages.tools`. */
export interface ToggleTool {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly isActive: (editor: Editor) => boolean;
  readonly toggle: (chain: ChainedCommands) => ChainedCommands;
}

export const MARK_TOOLS: readonly ToggleTool[] = [
  {
    id: "bold",
    icon: Bold,
    isActive: (editor) => editor.isActive("bold"),
    toggle: (chain) => chain.toggleBold(),
  },
  {
    id: "italic",
    icon: Italic,
    isActive: (editor) => editor.isActive("italic"),
    toggle: (chain) => chain.toggleItalic(),
  },
  {
    id: "underline",
    icon: Underline,
    isActive: (editor) => editor.isActive("underline"),
    toggle: (chain) => chain.toggleUnderline(),
  },
  {
    id: "code",
    icon: Code,
    isActive: (editor) => editor.isActive("code"),
    toggle: (chain) => chain.toggleCode(),
  },
];

/** Marks kept in the text style menu, so the bar stays short. */
export const SCRIPT_TOOLS: readonly ToggleTool[] = [
  {
    id: "subscript",
    icon: Subscript,
    isActive: (editor) => editor.isActive("subscript"),
    toggle: (chain) => chain.toggleSubscript(),
  },
  {
    id: "superscript",
    icon: Superscript,
    isActive: (editor) => editor.isActive("superscript"),
    toggle: (chain) => chain.toggleSuperscript(),
  },
];

export const BLOCK_TOOLS: readonly ToggleTool[] = [
  {
    id: "bulletList",
    icon: List,
    isActive: (editor) => editor.isActive("bulletList"),
    toggle: (chain) => chain.toggleBulletList(),
  },
  {
    id: "taskList",
    icon: ListChecks,
    isActive: (editor) => editor.isActive("taskList"),
    toggle: (chain) => chain.toggleTaskList(),
  },
  {
    id: "blockquote",
    icon: Quote,
    isActive: (editor) => editor.isActive("blockquote"),
    toggle: (chain) => chain.toggleBlockquote(),
  },
];

/** An action button; `id` is also its message key under `pages.tools`. */
export interface ActionTool {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly canRun: (editor: Editor) => boolean;
  readonly run: (chain: ChainedCommands) => ChainedCommands;
}

export const HISTORY_TOOLS: readonly ActionTool[] = [
  {
    id: "undo",
    icon: Undo2,
    canRun: (editor) => editor.can().undo(),
    run: (chain) => chain.undo(),
  },
  {
    id: "redo",
    icon: Redo2,
    canRun: (editor) => editor.can().redo(),
    run: (chain) => chain.redo(),
  },
];

export const BLOCK_KINDS = ["paragraph", "heading1", "heading2", "heading3"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

const HEADING_OF = { heading1: 1, heading2: 2, heading3: 3 } as const;

function isHeadingKind(kind: BlockKind): kind is keyof typeof HEADING_OF {
  return Object.hasOwn(HEADING_OF, kind);
}

/** The kind of the block the caret is in, or null when it is none of the four. */
export function currentBlockKind(editor: Editor): BlockKind | null {
  const kind = BLOCK_KINDS.find((candidate) => {
    if (!isHeadingKind(candidate)) return editor.isActive(candidate);
    return editor.isActive("heading", { level: HEADING_OF[candidate] });
  });
  return kind ?? null;
}

export function setBlockKind(chain: ChainedCommands, kind: BlockKind): ChainedCommands {
  if (!isHeadingKind(kind)) return chain.setParagraph();
  return chain.setHeading({ level: HEADING_OF[kind] });
}

export function isBlockKind(value: string): value is BlockKind {
  return BLOCK_KINDS.some((kind) => kind === value);
}
