import { PAGE_EMBED_NODE, type PageBlock, pageBlockSchema } from "@khizana/shared/host";
import type { Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown, gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { gfm } from "micromark-extension-gfm";
import type { MarkdownBlock, PageMarkdownCodec } from "../application/page-markdown";
import { BLOCKS, type EditorNode, editorNodeSchema, INNER_NODES, MARKS } from "./editor-json";
import { toEditor } from "./markdown-parse";
import { toMdast } from "./markdown-projection";

const BLOCK_SEPARATOR = "\n\n";
// Image and file blocks keep a host file id that markdown has nowhere to hold.
const LOSSY_BLOCKS: readonly string[] = [BLOCKS.image, BLOCKS.file];
const LOSSLESS_BLOCKS: readonly string[] = [
  ...Object.values(BLOCKS).filter((type) => !LOSSY_BLOCKS.includes(type)),
  PAGE_EMBED_NODE,
];

// Inline formatting markdown has no plain form for; the text survives a round trip, the rest not.
const EDITOR_ONLY_INLINE: readonly string[] = [
  MARKS.underline,
  MARKS.subscript,
  MARKS.superscript,
  MARKS.textColor,
  MARKS.highlight,
  INNER_NODES.date,
];

function holdsEditorOnlyInline(node: EditorNode): boolean {
  if (EDITOR_ONLY_INLINE.includes(node.type)) return true;
  if ((node.marks ?? []).some((mark) => EDITOR_ONLY_INLINE.includes(mark.type))) return true;
  return (node.content ?? []).some(holdsEditorOnlyInline);
}

function hasLosslessForm(block: PageBlock): boolean {
  if (!LOSSLESS_BLOCKS.includes(block.type)) return false;
  const parsed = editorNodeSchema.safeParse(block);
  return parsed.success && !holdsEditorOnlyInline(parsed.data);
}

function render(root: Root): string {
  return toMarkdown(root, { extensions: [gfmToMarkdown()] }).trimEnd();
}

function unsupportedMarker(block: PageBlock): string {
  return `<!-- block ${block.attrs.id}: ${block.type}, not shown as markdown -->`;
}

function projectBlock(block: PageBlock): MarkdownBlock {
  const parsed = editorNodeSchema.safeParse(block);
  const children = parsed.success ? toMdast(parsed.data) : [];
  const markdown = children.length === 0 ? null : render({ type: "root", children });
  return { id: block.attrs.id, type: block.type, markdown };
}

/** Markdown through the unified mdast tools, with GitHub's tables, task lists and strikethrough. */
export function createMdastPageMarkdown(): PageMarkdownCodec {
  return {
    blockSeparator: BLOCK_SEPARATOR,

    project(doc) {
      const blocks = doc.content.map(projectBlock);
      const lines = doc.content.map(
        (block, index) => blocks[index]?.markdown ?? unsupportedMarker(block),
      );
      return { blocks, markdown: lines.join(BLOCK_SEPARATOR) };
    },

    parse(markdown, newId) {
      const tree = fromMarkdown(markdown, {
        extensions: [gfm()],
        mdastExtensions: [gfmFromMarkdown()],
      });
      return tree.children
        .flatMap((node) => toEditor(node, newId))
        .flatMap((node) => {
          const block = pageBlockSchema.safeParse(node);
          return block.success ? [block.data] : [];
        });
    },

    hasLosslessForm,
  };
}
