import {
  CALLOUT_TONE_ATTR,
  HEADING_LEVELS,
  MENTION_LABEL_ATTR,
  MENTION_REF_ATTR,
  PAGE_EMBED_NODE,
  parseRef,
} from "@khizana/shared/host";
import type { Blockquote, List, ListItem, Paragraph, PhrasingContent, RootContent } from "mdast";
import { toString as plainText } from "mdast-util-to-string";
import { BLOCKS, type EditorMark, type EditorNode, INNER_NODES, MARKS } from "./editor-json";
import { embedAttrsOf } from "./markdown-embeds";
import { calloutOpener, isTocParagraph } from "./markdown-markers";
import { CELL_BREAK, tableToEditor } from "./markdown-tables";

type NewId = () => string;

function withMark(nodes: readonly EditorNode[], mark: EditorMark): EditorNode[] {
  return nodes.map((node) =>
    node.type === INNER_NODES.text ? { ...node, marks: [...(node.marks ?? []), mark] } : node,
  );
}

function inline(node: PhrasingContent): EditorNode[] {
  switch (node.type) {
    case "text":
      return node.value === "" ? [] : [{ type: INNER_NODES.text, text: node.value }];
    case "inlineCode":
      return [{ type: INNER_NODES.text, text: node.value, marks: [{ type: MARKS.code }] }];
    case "break":
      return [{ type: INNER_NODES.hardBreak }];
    case "html":
      if (node.value === CELL_BREAK) return [{ type: INNER_NODES.hardBreak }];
      return node.value === "" ? [] : [{ type: INNER_NODES.text, text: node.value }];
    case "strong":
      return withMark(node.children.flatMap(inline), { type: MARKS.bold });
    case "emphasis":
      return withMark(node.children.flatMap(inline), { type: MARKS.italic });
    case "delete":
      return withMark(node.children.flatMap(inline), { type: MARKS.strike });
    case "link": {
      if (parseRef(node.url) !== null) {
        const attrs = { [MENTION_REF_ATTR]: node.url, [MENTION_LABEL_ATTR]: plainText(node) };
        return [{ type: INNER_NODES.mention, attrs }];
      }
      return withMark(node.children.flatMap(inline), {
        type: MARKS.link,
        attrs: { href: node.url },
      });
    }
    default: {
      const text = plainText(node);
      return text === "" ? [] : [{ type: INNER_NODES.text, text }];
    }
  }
}

function phrasing(children: readonly PhrasingContent[]): EditorNode[] {
  return children.flatMap(inline);
}

function block(type: string, newId: NewId, rest: Omit<EditorNode, "type"> = {}): EditorNode {
  return { type, ...rest, attrs: { ...rest.attrs, id: newId() } };
}

// An image block shows a stored host file, which markdown cannot name, so an image in markdown
// reads as its alt text; an image of a page reference alone in its paragraph is an embed.
function paragraph(node: Paragraph, newId: NewId): EditorNode {
  const embed = embedAttrsOf(node);
  if (embed !== null) return block(PAGE_EMBED_NODE, newId, { attrs: embed });
  if (isTocParagraph(node)) return block(BLOCKS.tableOfContents, newId);
  return block(BLOCKS.paragraph, newId, { content: phrasing(node.children) });
}

function listItem(item: ListItem, task: boolean, newId: NewId): EditorNode {
  const content = item.children.flatMap((child) => toEditor(child, newId));
  if (!task) return block(INNER_NODES.listItem, newId, { content });
  return block(INNER_NODES.taskItem, newId, { content, attrs: { checked: item.checked === true } });
}

function listType(node: List, task: boolean): string {
  if (task) return BLOCKS.taskList;
  return node.ordered === true ? BLOCKS.orderedList : BLOCKS.bulletList;
}

function list(node: List, newId: NewId): EditorNode {
  const task = node.children.some((item) => typeof item.checked === "boolean");
  const content = node.children.map((item) => listItem(item, task, newId));
  return block(listType(node, task), newId, { content });
}

function quote(node: Blockquote, newId: NewId): EditorNode {
  const [first] = node.children;
  const opener = first?.type === "paragraph" ? first.children[0] : undefined;
  const callout = opener?.type === "text" ? calloutOpener(opener.value) : null;
  if (callout !== null && opener?.type === "text" && first?.type === "paragraph") {
    const rest = opener.value.slice(callout.marker.length).replace(/^\s+/, "");
    const children: PhrasingContent[] = [{ type: "text", value: rest }, ...first.children.slice(1)];
    const attrs = { [CALLOUT_TONE_ATTR]: callout.tone };
    return block(BLOCKS.callout, newId, { attrs, content: phrasing(children) });
  }
  return block(BLOCKS.blockquote, newId, {
    content: node.children.flatMap((child) => toEditor(child, newId)),
  });
}

function headingLevel(depth: number): number {
  return Math.min(depth, HEADING_LEVELS[HEADING_LEVELS.length - 1] ?? depth);
}

/** The editor blocks for one markdown node; anything outside the block set reads as its text. */
export function toEditor(node: RootContent, newId: NewId): EditorNode[] {
  switch (node.type) {
    case "paragraph":
      return [paragraph(node, newId)];
    case "heading":
      return [
        block(BLOCKS.heading, newId, {
          attrs: { level: headingLevel(node.depth) },
          content: phrasing(node.children),
        }),
      ];
    case "list":
      return [list(node, newId)];
    case "blockquote":
      return [quote(node, newId)];
    case "code": {
      const content = node.value === "" ? [] : [{ type: INNER_NODES.text, text: node.value }];
      return [block(BLOCKS.codeBlock, newId, { attrs: { language: node.lang ?? null }, content })];
    }
    case "thematicBreak":
      return [block(BLOCKS.horizontalRule, newId)];
    case "table":
      return [tableToEditor(node, newId, phrasing)];
    default: {
      const text = plainText(node);
      if (text === "") return [];
      return [block(BLOCKS.paragraph, newId, { content: [{ type: INNER_NODES.text, text }] })];
    }
  }
}
