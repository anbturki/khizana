import {
  EMBED_VERSION_MODE,
  formatRef,
  PAGE_RESOURCE_KIND,
  type PageEmbedAttrs,
  PLATFORM_APP,
  pageEmbedSchema,
  pageRef,
  parseRef,
} from "@khizana/shared/host";
import type { Paragraph, RootContent } from "mdast";
import type { EditorNode } from "./editor-json";

// An embed is a paragraph holding only an image of a page reference: the version in the query
// pins it, and the image title names the board or heading. Any other image stays an image.
const EMBED_ALT = "embed";

export type ParsedEmbedAttrs = Omit<PageEmbedAttrs, "id">;

export function embedToMdast(node: EditorNode): RootContent[] {
  const parsed = pageEmbedSchema.safeParse(node);
  if (!parsed.success) return [];
  const { page, target, version } = parsed.data.attrs;
  const ref = { ...pageRef(page), version: version?.toString() };
  return [
    {
      type: "paragraph",
      children: [{ type: "image", url: formatRef(ref), alt: EMBED_ALT, title: target ?? null }],
    },
  ];
}

/** The embed a paragraph spells, or null for any other paragraph. */
export function embedAttrsOf(node: Paragraph): ParsedEmbedAttrs | null {
  const [only, ...rest] = node.children;
  if (only?.type !== "image" || rest.length > 0) return null;
  const ref = parseRef(only.url);
  if (ref === null || ref.app !== PLATFORM_APP || ref.kind !== PAGE_RESOURCE_KIND) return null;
  const target = only.title ?? undefined;
  if (ref.version === undefined) {
    return { page: ref.id, target, mode: EMBED_VERSION_MODE.latest, version: undefined };
  }
  return { page: ref.id, target, mode: EMBED_VERSION_MODE.pinned, version: Number(ref.version) };
}
