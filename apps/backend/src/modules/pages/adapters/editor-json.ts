import {
  type BlockType,
  DATE_NODE,
  MENTION_NODE,
  TABLE_OF_CONTENTS_NODE,
  TONE_MARKS,
} from "@khizana/shared/host";
import { z } from "zod";

/** The editor JSON shape a page body is stored in, read loosely so unknown fields survive. */
export interface EditorNode {
  readonly type: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly content?: readonly EditorNode[];
  readonly text?: string;
  readonly marks?: readonly EditorMark[];
}

export interface EditorMark {
  readonly type: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
}

const markSchema = z.object({
  type: z.string(),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

export const editorNodeSchema: z.ZodType<EditorNode> = z.lazy(() =>
  z.object({
    type: z.string(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(editorNodeSchema).optional(),
    text: z.string().optional(),
    marks: z.array(markSchema).optional(),
  }),
);

export const BLOCKS = {
  paragraph: "paragraph",
  heading: "heading",
  bulletList: "bulletList",
  orderedList: "orderedList",
  taskList: "taskList",
  blockquote: "blockquote",
  codeBlock: "codeBlock",
  horizontalRule: "horizontalRule",
  callout: "callout",
  image: "image",
  file: "file",
  table: "table",
  tableOfContents: TABLE_OF_CONTENTS_NODE,
} as const satisfies Record<string, BlockType>;

export const INNER_NODES = {
  listItem: "listItem",
  taskItem: "taskItem",
  text: "text",
  hardBreak: "hardBreak",
  mention: MENTION_NODE,
  date: DATE_NODE,
} as const;

export const MARKS = {
  bold: "bold",
  italic: "italic",
  strike: "strike",
  code: "code",
  link: "link",
  underline: "underline",
  subscript: "subscript",
  superscript: "superscript",
  ...TONE_MARKS,
} as const;

export function stringAttr(
  node: { readonly attrs?: Readonly<Record<string, unknown>> },
  name: string,
) {
  const value = node.attrs?.[name];
  return typeof value === "string" ? value : null;
}

export function numberAttr(
  node: { readonly attrs?: Readonly<Record<string, unknown>> },
  name: string,
) {
  const value = node.attrs?.[name];
  return typeof value === "number" ? value : null;
}
