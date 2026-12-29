import type { ChainedCommands, Editor, Extensions, JSONContent } from "@tiptap/core";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { EditorBlockType } from "../editor-block-types";

export const SLASH_ACTIONS = { insert: "insert", upload: "upload", embed: "embed" } as const;

/** A file the host file service stored for pages, as a block needs it. */
export interface UploadedFile {
  readonly id: string;
  readonly name: string;
  readonly href: string;
}

interface SlashItemBase {
  /** Also the item's message key under `pages.blocks`. */
  readonly id: string;
  readonly icon: LucideIcon;
  readonly keywords: readonly string[];
}

/** Turns the current paragraph into the block. */
export interface InsertSlashItem extends SlashItemBase {
  readonly action: typeof SLASH_ACTIONS.insert;
  readonly insert: (chain: ChainedCommands) => ChainedCommands;
}

/** Asks for a file, stores it, then adds the block that shows it. */
export interface UploadSlashItem extends SlashItemBase {
  readonly action: typeof SLASH_ACTIONS.upload;
  /** The file picker's accept list. */
  readonly accept: string;
  readonly node: (file: UploadedFile) => JSONContent;
}

/** Opens the page picker, then adds a block that shows the chosen page. */
export interface EmbedSlashItem extends SlashItemBase {
  readonly action: typeof SLASH_ACTIONS.embed;
}

export type SlashItem = InsertSlashItem | UploadSlashItem | EmbedSlashItem;

/** The published content path of a stored file, from its id. */
export type FileUrl = (fileId: string) => string;

/** Blocks the page draws with a React view; without one they render as plain HTML. */
export const VIEWED_BLOCKS = {
  codeBlock: "codeBlock",
  tableOfContents: "tableOfContents",
} as const;
export type ViewedBlock = (typeof VIEWED_BLOCKS)[keyof typeof VIEWED_BLOCKS];
export type NodeViews = Partial<Record<ViewedBlock, ComponentType<ReactNodeViewProps>>>;

/** What the editor hands every block when it builds its extensions. */
export interface BlockContext {
  readonly unsupportedLabel: string;
  readonly fileUrl: FileUrl;
  /** Draws an embed; without it an embed is a plain placeholder, as in a headless editor. */
  readonly embedView?: ComponentType<ReactNodeViewProps>;
  /** Opens a page, for Enter on a selected embed. */
  readonly openPage?: (pageId: string) => void;
  /** Files pasted or dropped into the body; `pos` is where a drop landed. */
  readonly onFiles?: (editor: Editor, files: readonly File[], pos: number | null) => void;
  readonly nodeViews?: NodeViews;
  /** An ISO day as the reader reads dates; the ISO day itself when absent. */
  readonly formatDate?: (isoDay: string) => string;
  /** Opens find and replace, for Mod-F while editing. */
  readonly onFind?: () => void;
}

export interface BlockDefinition {
  readonly type: EditorBlockType;
  /** Editor extensions beyond the starter kit that this block needs. */
  readonly extensions: (context: BlockContext) => Extensions;
  readonly slash: readonly SlashItem[];
}
