import { BLOCK_TYPES, PAGE_EMBED_NODE } from "@khizana/shared/host";

/** Every top-level block the page editor edits: the stored block types plus embeds. */
export const EDITOR_BLOCK_TYPES = [...BLOCK_TYPES, PAGE_EMBED_NODE] as const;
export type EditorBlockType = (typeof EDITOR_BLOCK_TYPES)[number];

export function isEditorBlockType(value: string): value is EditorBlockType {
  return EDITOR_BLOCK_TYPES.some((type) => type === value);
}
