import { z } from "zod";
import { PLATFORM_APP } from "./constants";
import { DATE_ATTR, DATE_NODE } from "./page-formatting";
import { FILE_ID_ATTR, MAX_DOC_DEPTH, type PageDoc } from "./pages";
import type { ResourceRef } from "./refs";

export const PAGE_RESOURCE_KIND = "page";
/** An inline mention of any resource, stored as its `khizana:` reference. */
export const MENTION_NODE = "mention";
export const MENTION_REF_ATTR = "ref";
export const MENTION_LABEL_ATTR = "label";
// Media types a page accepts in the host file service, in its accept-list form.
export const PAGE_FILE_ACCEPT = [
  "image/*",
  "audio/*",
  "video/*",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
] as const;

export function pageRef(id: string): ResourceRef {
  return { app: PLATFORM_APP, kind: PAGE_RESOURCE_KIND, id };
}

export interface PageContent {
  /** Plain text of the body, one line per block, for search. */
  readonly text: string;
  /** Every `khizana:` reference a mention names, once each. */
  readonly mentions: readonly string[];
  /** Every host file an image or file block names, once each. */
  readonly fileIds: readonly string[];
}

const node = z.object({
  type: z.string().optional(),
  text: z.string().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
  content: z.array(z.unknown()).optional(),
});

interface Collected {
  readonly lines: string[];
  readonly mentions: Set<string>;
  readonly fileIds: Set<string>;
}

function stringAttr(attrs: Record<string, unknown> | undefined, name: string): string | null {
  const value = attrs?.[name];
  return typeof value === "string" && value !== "" ? value : null;
}

const INLINE_LEAVES: readonly (string | undefined)[] = [MENTION_NODE, DATE_NODE];

function isInline(value: unknown): boolean {
  const parsed = node.safeParse(value);
  return (
    parsed.success && (parsed.data.text !== undefined || INLINE_LEAVES.includes(parsed.data.type))
  );
}

function inlineText(value: unknown, collected: Collected, depth = 0): string {
  if (depth > MAX_DOC_DEPTH) return "";
  const parsed = node.safeParse(value);
  if (!parsed.success) return "";
  const { type, text, attrs, content } = parsed.data;
  const fileId = stringAttr(attrs, FILE_ID_ATTR);
  if (fileId !== null) collected.fileIds.add(fileId);
  if (type === MENTION_NODE) {
    const ref = stringAttr(attrs, MENTION_REF_ATTR);
    if (ref !== null) collected.mentions.add(ref);
    return stringAttr(attrs, MENTION_LABEL_ATTR) ?? "";
  }
  if (type === DATE_NODE) return stringAttr(attrs, DATE_ATTR) ?? "";
  if (text !== undefined) return text;
  const children = content ?? [];
  if (children.some(isInline)) {
    return children.map((child) => inlineText(child, collected, depth + 1)).join("");
  }
  for (const child of children) {
    const line = inlineText(child, collected, depth + 1);
    if (line !== "") collected.lines.push(line);
  }
  return "";
}

/** The plain text of one node of a body, a line per block inside it. */
export function nodeText(value: unknown): string {
  const collected: Collected = { lines: [], mentions: new Set(), fileIds: new Set() };
  const line = inlineText(value, collected);
  return [...collected.lines, line].filter((one) => one !== "").join("\n");
}

/** What a page body says, mentions and shows, derived on every save and never stored. */
export function pageContent(doc: PageDoc): PageContent {
  const collected: Collected = { lines: [], mentions: new Set(), fileIds: new Set() };
  for (const block of doc.content) {
    const line = inlineText(block, collected);
    if (line !== "") collected.lines.push(line);
  }
  return {
    text: collected.lines.join("\n"),
    mentions: [...collected.mentions],
    fileIds: [...collected.fileIds],
  };
}
