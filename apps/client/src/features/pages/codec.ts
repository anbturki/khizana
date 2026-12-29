import {
  PAGE_EMBED_NODE,
  type PageBlock,
  type PageDoc,
  pageBlockSchema,
  pageDocSchema,
  UNSUPPORTED_BLOCK,
} from "@khizana/shared/host";
import { isEditorBlockType } from "./editor-block-types";

/** The attribute an unsupported block keeps the stored block in, exactly as it came. */
export const ORIGINAL_ATTR = "original";

function isEditable(type: string): boolean {
  return isEditorBlockType(type) && type !== UNSUPPORTED_BLOCK;
}

function wrapUnknown(block: PageBlock): PageBlock {
  if (isEditable(block.type)) return block;
  return { type: UNSUPPORTED_BLOCK, attrs: { id: block.attrs.id, [ORIGINAL_ATTR]: block } };
}

function unwrapUnsupported(block: PageBlock): PageBlock {
  if (block.type !== UNSUPPORTED_BLOCK) return block;
  const original = pageBlockSchema.safeParse(block.attrs[ORIGINAL_ATTR]);
  return original.success ? original.data : block;
}

// Image and file blocks are drawn from their file id; a link kept from an older save is dropped
// so the body saves under the current rule.
const FILE_LINK_ATTRS: Readonly<Record<string, string>> = { image: "src", file: "href" };

function withoutFileLink(block: PageBlock): PageBlock {
  const linkAttr = Object.hasOwn(FILE_LINK_ATTRS, block.type)
    ? FILE_LINK_ATTRS[block.type]
    : undefined;
  if (linkAttr === undefined) return block;
  const { [linkAttr]: _dropped, ...attrs } = block.attrs;
  return { ...block, attrs: { ...attrs, id: block.attrs.id } };
}

/** What the editor loads: a block type it cannot edit becomes a placeholder holding the block. */
export function toEditorDoc(doc: PageDoc): PageDoc {
  return { ...doc, content: doc.content.map(withoutFileLink).map(wrapUnknown) };
}

const ID_KEY = "id";

function isEmptyObject(value: unknown): boolean {
  return typeof value === "object" && value !== null && Object.keys(value).length === 0;
}

// Ids, empty defaults and the attribute objects they leave empty are dropped and keys sorted, so
// the editor's own attribute order and defaults read the same as the stored body.
function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable);
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value)
    .filter(([key, entry]) => key !== ID_KEY && entry !== null)
    .map(([key, entry]): [string, unknown] => [key, comparable(entry)])
    .filter(([, entry]) => !isEmptyObject(entry));
  return Object.fromEntries(entries.sort(([left], [right]) => left.localeCompare(right)));
}

const PARAGRAPH = "paragraph";

function isEmptyParagraph(block: PageBlock | undefined): boolean {
  const content: unknown = block?.content;
  const empty = content === undefined || (Array.isArray(content) && content.length === 0);
  return block?.type === PARAGRAPH && empty;
}

// The editor keeps an empty paragraph after a closing block you cannot type into.
function withoutTrailingEmpty(doc: PageDoc): PageDoc {
  const content = [...doc.content];
  while (isEmptyParagraph(content.at(-1))) content.pop();
  return { ...doc, content };
}

/**
 * True when two bodies differ only in what the editor adds on its own: block ids, empty
 * defaults, and the empty paragraph it keeps at the end.
 */
export function sameBodyIgnoringIds(a: PageDoc, b: PageDoc): boolean {
  const left = comparable(withoutTrailingEmpty(a));
  const right = comparable(withoutTrailingEmpty(b));
  return JSON.stringify(left) === JSON.stringify(right);
}

// The editor fills every embed attribute with its default; an empty target or version is saved
// left out, the way the stored body names it.
const EMBED_OPTIONAL_ATTRS: readonly string[] = ["target", "version"];

function withoutEmptyEmbedAttrs(block: PageBlock): PageBlock {
  if (block.type !== PAGE_EMBED_NODE) return block;
  const attrs = Object.entries(block.attrs).filter(
    ([key, value]) => !(EMBED_OPTIONAL_ATTRS.includes(key) && value === null),
  );
  return { ...block, attrs: { ...Object.fromEntries(attrs), id: block.attrs.id } };
}

/** What is saved: placeholders give back the block they hold. Null when the editor JSON is not a page body. */
export function fromEditorDoc(json: unknown): PageDoc | null {
  const parsed = pageDocSchema.safeParse(json);
  if (!parsed.success) return null;
  const content = parsed.data.content.map(unwrapUnsupported).map(withoutEmptyEmbedAttrs);
  return { ...parsed.data, content };
}
