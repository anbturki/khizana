import {
  emptyPageDoc,
  HEADING_LEVELS,
  PAGE_DOC_TYPE,
  PAGE_KIND,
  PAGE_LIMITS,
  type PageBlock,
  type PageDoc,
  pageContent,
  pageDocWriteSchema,
  storedPageDocSchema,
} from "@khizana/shared/host";
import type { OutlineEntry, PageKindAdapter } from "../../application/page-kinds/page-kind-port";
import { BLOCKS, numberAttr } from "../editor-json";
import { LEVEL_ATTR } from "../markdown-projection";

const [TOP_HEADING_LEVEL] = HEADING_LEVELS;

function blockText(block: PageBlock): string {
  return pageContent({ type: PAGE_DOC_TYPE, content: [block] }).text;
}

function headingLevel(block: PageBlock): number | null {
  if (block.type !== BLOCKS.heading) return null;
  return numberAttr(block, LEVEL_ATTR) ?? TOP_HEADING_LEVEL;
}

function sectionBlocks(blocks: readonly PageBlock[], index: number, level: number) {
  const rest = blocks.slice(index + 1);
  const next = rest.findIndex((block) => {
    const other = headingLevel(block);
    return other !== null && other <= level;
  });
  return blocks.slice(index, next === -1 ? blocks.length : index + 1 + next);
}

function headingEntries(blocks: readonly PageBlock[]): OutlineEntry[] {
  return blocks.flatMap((block, index) => {
    const level = headingLevel(block);
    if (level === null) return [];
    const section = sectionBlocks(blocks, index, level);
    const charCount = section.reduce((total, one) => total + blockText(one).length, 0);
    return [{ id: block.attrs.id, title: blockText(block), level, charCount }];
  });
}

/** A block document: the editor JSON every page held before kinds existed. */
export const docPageKind: PageKindAdapter = {
  kind: PAGE_KIND.doc,
  maxBytes: PAGE_LIMITS.docMaxBytes,
  emptyContent: emptyPageDoc,
  parseContent(input) {
    const parsed = pageDocWriteSchema.safeParse(input);
    if (!parsed.success) return { ok: false, issues: parsed.error.issues };
    return { ok: true, content: parsed.data };
  },
  readStored(raw) {
    const parsed = storedPageDocSchema.safeParse(raw);
    return parsed.success ? parsed.data : emptyPageDoc();
  },
  extractText(content: PageDoc) {
    return pageContent(content).text;
  },
  outline(content: PageDoc) {
    return headingEntries(content.content);
  },
  sections: () => [],
  fileIds(content: PageDoc) {
    return pageContent(content).fileIds;
  },
  mentions(content: PageDoc) {
    return pageContent(content).mentions;
  },
};
