import {
  DATE_ATTR,
  IMAGE_CAPTION_ATTR,
  MENTION_LABEL_ATTR,
  MENTION_REF_ATTR,
  PAGE_EMBED_NODE,
} from "@khizana/shared/host";
import type { BlockContent, ListItem, PhrasingContent, RootContent } from "mdast";
import {
  BLOCKS,
  type EditorMark,
  type EditorNode,
  INNER_NODES,
  MARKS,
  numberAttr,
  stringAttr,
} from "./editor-json";
import { embedToMdast } from "./markdown-embeds";
import { calloutMarker, TOC_MARKER } from "./markdown-markers";
import { tableToMdast } from "./markdown-tables";

const LANGUAGE_ATTR = "language";
export const LEVEL_ATTR = "level";
const CHECKED_ATTR = "checked";
const HEADING_DEPTHS = [1, 2, 3, 4, 5, 6] as const;

function depthOf(level: number) {
  return HEADING_DEPTHS.find((depth) => depth === level) ?? HEADING_DEPTHS[0];
}

function wrapMark(mark: EditorMark, inner: PhrasingContent): PhrasingContent {
  switch (mark.type) {
    case MARKS.bold:
      return { type: "strong", children: [inner] };
    case MARKS.italic:
      return { type: "emphasis", children: [inner] };
    case MARKS.strike:
      return { type: "delete", children: [inner] };
    case MARKS.link:
      return { type: "link", url: stringAttr(mark, "href") ?? "", children: [inner] };
    default:
      return inner;
  }
}

function inline(node: EditorNode): PhrasingContent[] {
  if (node.type === INNER_NODES.hardBreak) return [{ type: "break" }];
  if (node.type === INNER_NODES.mention) {
    const label = stringAttr(node, MENTION_LABEL_ATTR) ?? "";
    const url = stringAttr(node, MENTION_REF_ATTR) ?? "";
    return [{ type: "link", url, children: [{ type: "text", value: label }] }];
  }
  if (node.type === INNER_NODES.date)
    return [{ type: "text", value: stringAttr(node, DATE_ATTR) ?? "" }];
  if (node.text === undefined) return [];
  const marks = node.marks ?? [];
  const isCode = marks.some((mark) => mark.type === MARKS.code);
  const base: PhrasingContent = isCode
    ? { type: "inlineCode", value: node.text }
    : { type: "text", value: node.text };
  return [marks.reduce<PhrasingContent>((inner, mark) => wrapMark(mark, inner), base)];
}

function phrasing(node: EditorNode): PhrasingContent[] {
  return (node.content ?? []).flatMap(inline);
}

function listItem(node: EditorNode, task: boolean): ListItem {
  const checked = task ? node.attrs?.[CHECKED_ATTR] === true : null;
  const children = (node.content ?? []).flatMap(blockContent);
  return { type: "listItem", spread: false, checked, children };
}

function blockContent(node: EditorNode): BlockContent[] {
  return toMdast(node).flatMap((content) => (isBlockContent(content) ? [content] : []));
}

function isBlockContent(content: RootContent): content is BlockContent {
  return content.type !== "definition" && content.type !== "footnoteDefinition";
}

/** The mdast for one editor block; empty when the block has no markdown form. */
export function toMdast(node: EditorNode): RootContent[] {
  switch (node.type) {
    case BLOCKS.paragraph:
      return [{ type: "paragraph", children: phrasing(node) }];
    case BLOCKS.heading: {
      const depth = depthOf(numberAttr(node, LEVEL_ATTR) ?? HEADING_DEPTHS[0]);
      return [{ type: "heading", depth, children: phrasing(node) }];
    }
    case BLOCKS.bulletList:
    case BLOCKS.orderedList:
    case BLOCKS.taskList: {
      const task = node.type === BLOCKS.taskList;
      const items = (node.content ?? []).map((item) => listItem(item, task));
      return [
        { type: "list", ordered: node.type === BLOCKS.orderedList, spread: false, children: items },
      ];
    }
    case BLOCKS.blockquote:
      return [{ type: "blockquote", children: (node.content ?? []).flatMap(blockContent) }];
    case BLOCKS.callout:
      return [
        {
          type: "blockquote",
          children: [
            {
              type: "paragraph",
              children: [{ type: "text", value: `${calloutMarker(node)}\n` }, ...phrasing(node)],
            },
          ],
        },
      ];
    case BLOCKS.codeBlock:
      return [
        {
          type: "code",
          lang: stringAttr(node, LANGUAGE_ATTR),
          value: (node.content ?? []).map((child) => child.text ?? "").join(""),
        },
      ];
    case BLOCKS.horizontalRule:
      return [{ type: "thematicBreak" }];
    case BLOCKS.image:
      return [
        {
          type: "paragraph",
          children: [
            {
              type: "image",
              url: stringAttr(node, "src") ?? "",
              alt: stringAttr(node, "alt"),
              title: stringAttr(node, IMAGE_CAPTION_ATTR),
            },
          ],
        },
      ];
    case BLOCKS.file:
      return [
        {
          type: "paragraph",
          children: [
            {
              type: "link",
              url: stringAttr(node, "href") ?? "",
              children: [{ type: "text", value: stringAttr(node, "name") ?? "" }],
            },
          ],
        },
      ];
    case BLOCKS.table:
      return tableToMdast(node, phrasing);
    case BLOCKS.tableOfContents:
      return [{ type: "paragraph", children: [{ type: "text", value: TOC_MARKER }] }];
    case PAGE_EMBED_NODE:
      return embedToMdast(node);
    default:
      return [];
  }
}
