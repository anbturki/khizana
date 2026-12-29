import { HEADING_LEVELS } from "@khizana/shared/host";
import type { Extensions } from "@tiptap/core";
import { FileHandler } from "@tiptap/extension-file-handler";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { UniqueID } from "@tiptap/extension-unique-id";
import { StarterKit } from "@tiptap/starter-kit";
import { BlockMoveKeys } from "../block-move-keys";
import { DateNode } from "../date-node";
import { EDITOR_BLOCK_TYPES, type EditorBlockType } from "../editor-block-types";
import { FindReplace } from "../find-replace";
import { Mention } from "../mention-node";
import { Highlight, TextColor } from "../tone-marks";
import type { BlockContext, BlockDefinition, SlashItem } from "./block-definition";
import { blockquoteBlock } from "./blockquote";
import { bulletListBlock } from "./bullet-list";
import { calloutBlock } from "./callout";
import { codeBlockBlock } from "./code-block";
import { embedBlock } from "./embed";
import { fileBlock } from "./file";
import { headingBlock } from "./heading";
import { horizontalRuleBlock } from "./horizontal-rule";
import { imageBlock } from "./image";
import { orderedListBlock } from "./ordered-list";
import { paragraphBlock } from "./paragraph";
import { tableBlock } from "./table";
import { tableOfContentsBlock } from "./table-of-contents";
import { taskListBlock } from "./task-list";
import { unsupportedBlock } from "./unsupported";

export {
  type BlockContext,
  type BlockDefinition,
  type EmbedSlashItem,
  type NodeViews,
  SLASH_ACTIONS,
  type SlashItem,
  type UploadedFile,
} from "./block-definition";

export const BLOCK_REGISTRY = {
  paragraph: paragraphBlock,
  heading: headingBlock,
  bulletList: bulletListBlock,
  orderedList: orderedListBlock,
  taskList: taskListBlock,
  blockquote: blockquoteBlock,
  codeBlock: codeBlockBlock,
  horizontalRule: horizontalRuleBlock,
  callout: calloutBlock,
  image: imageBlock,
  file: fileBlock,
  table: tableBlock,
  tableOfContents: tableOfContentsBlock,
  unsupported: unsupportedBlock,
  embed: embedBlock,
} as const satisfies Record<EditorBlockType, BlockDefinition>;

const DEFINITIONS: readonly BlockDefinition[] = EDITOR_BLOCK_TYPES.map(
  (type) => BLOCK_REGISTRY[type],
);

// Paragraphs and list items inside a list get ids as well, so any block a later edit addresses by
// id has one; the stored schema only demands them on top-level blocks.
const ID_CARRYING_NODES = [...EDITOR_BLOCK_TYPES, "listItem", "taskItem"];

export const SLASH_ITEMS: readonly SlashItem[] = DEFINITIONS.flatMap((block) => block.slash);

function fileHandler({ onFiles }: BlockContext): Extensions {
  if (onFiles === undefined) return [];
  return [
    FileHandler.configure({
      onPaste: (editor, files) => onFiles(editor, files, null),
      onDrop: (editor, files, pos) => onFiles(editor, files, pos),
    }),
  ];
}

/**
 * Every extension the page editor runs: the starter kit, each block's own, inline formatting,
 * stable block ids, keyboard block moves, find and replace, and pasted or dropped files when the
 * editor uploads them.
 */
export function editorExtensions(context: BlockContext): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      link: { openOnClick: false },
      codeBlock: false,
    }),
    ...DEFINITIONS.flatMap((block) => block.extensions(context)),
    Subscript,
    Superscript,
    TextColor,
    Highlight,
    Mention,
    DateNode.configure({ format: context.formatDate ?? ((isoDay) => isoDay) }),
    FindReplace.configure({ onFind: context.onFind ?? null }),
    UniqueID.configure({ types: ID_CARRYING_NODES }),
    BlockMoveKeys,
    ...fileHandler(context),
  ];
}
