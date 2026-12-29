// Values are the editor's node names: a page body is stored as editor JSON, so a block's type is
// the name the editor reads it back by.
export const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "callout",
  "image",
  "file",
  "table",
  "tableOfContents",
  "unsupported",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/** Stands in for a block whose type is not installed, carrying it untouched. */
export const UNSUPPORTED_BLOCK = "unsupported" satisfies BlockType;

export const HEADING_LEVELS = [1, 2, 3] as const;
export type HeadingLevel = (typeof HEADING_LEVELS)[number];

export function isBlockType(value: string): value is BlockType {
  return BLOCK_TYPES.some((type) => type === value);
}
