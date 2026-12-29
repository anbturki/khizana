import {
  type CanvasLink,
  type CanvasNote,
  PAGE_INCLUDES,
  PAGE_READ_LIMITS,
  type PageInclude,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { EmbedSummary } from "./embed-use-cases";
import type { PageUseCaseDeps, PageView } from "./page-deps";
import type { BoardFrame, OutlineEntry } from "./page-kinds/page-kind-port";
import { boardsOf, docOf, kindAdapter, requireDoc } from "./page-kinds/resolve-kind";
import type { MarkdownBlock, MarkdownProjection } from "./page-markdown";
import {
  blockStarts,
  findSection,
  type PageSection,
  pageSections,
  sectionOfHeading,
} from "./page-sections";
import { checkedOffset, sliceText, type TextSlice } from "./text-slice";

const [OUTLINE, BLOCKS, FULL] = PAGE_INCLUDES;
const MAX_CHARS = PAGE_READ_LIMITS.maxChars;

export interface ReadPageInput {
  readonly pageId: string;
  /** A sectionId, or a heading's text; absent reads the whole page. */
  readonly section?: string;
  /** Characters into the section, or into the page, to start from. */
  readonly offset?: number;
}

export interface PageRead {
  readonly page: PageView;
  readonly section: PageSection | null;
  readonly slice: TextSlice;
}

export interface PageOutlineEntry {
  readonly sectionId: string;
  readonly heading: string;
  readonly level: number;
  /** Including subsections. */
  readonly charCount: number;
  /** Only for a board. */
  readonly frame?: BoardFrame;
}

export interface OutlineInput {
  readonly pageId: string;
  readonly include?: PageInclude;
  readonly offset?: number;
}

/** A top-level block; one longer than a read carries comes back without its markdown. */
export interface SlicedBlock extends MarkdownBlock {
  readonly charCount: number;
  readonly tooLarge: boolean;
}

export interface BlockSlice {
  readonly items: readonly SlicedBlock[];
  readonly offset: number;
  readonly totalChars: number;
  readonly truncated: boolean;
  readonly nextOffset: number | null;
}

export interface PageOutlineView {
  readonly page: PageView;
  readonly outline: readonly PageOutlineEntry[];
  readonly outlineTruncated: boolean;
  /** The whole body's length in markdown characters. */
  readonly totalChars: number;
  readonly markdown?: TextSlice;
  readonly blocks?: BlockSlice;
  /** The stylesheet's length, for a page of boards; its markup is read a board at a time. */
  readonly stylesChars?: number;
  /** A canvas's sticky notes and the links between its boards; absent for a doc. */
  readonly notes?: readonly CanvasNote[];
  readonly links?: readonly CanvasLink[];
  /** What each embed of a doc shows; absent when it has none. */
  readonly embeds?: readonly EmbedSummary[];
}

interface PageReads {
  readonly getPage: (ctx: CallContext, id: string) => Promise<PageView>;
  readonly embedSummaries: (workspaceId: string, page: PageView) => Promise<EmbedSummary[]>;
}

function toEntry(section: PageSection): PageOutlineEntry {
  const { sectionId, heading, level } = section;
  return { sectionId, heading, level, charCount: section.end - section.start };
}

function kindEntry(entry: OutlineEntry): PageOutlineEntry {
  return {
    sectionId: entry.id,
    heading: entry.title,
    level: entry.level,
    charCount: entry.charCount,
    frame: entry.frame,
  };
}

function sliced(block: MarkdownBlock): SlicedBlock {
  const charCount = block.markdown?.length ?? 0;
  const tooLarge = charCount > MAX_CHARS;
  return { ...block, markdown: tooLarge ? null : block.markdown, charCount, tooLarge };
}

function blockSlice(
  projection: MarkdownProjection,
  starts: readonly number[],
  offset: number,
): BlockSlice {
  checkedOffset(offset, projection.markdown.length);
  const totalChars = projection.markdown.length;
  const startOf = (index: number) => starts[index] ?? totalChars;
  const first = starts.findIndex((start) => start >= offset);
  const from = first === -1 ? projection.blocks.length : first;
  let next = from;
  while (next < projection.blocks.length) {
    const fits = startOf(next + 1) - startOf(from) <= MAX_CHARS;
    if (next > from && !fits) break;
    next += 1;
  }
  const truncated = next < projection.blocks.length;
  return {
    items: projection.blocks.slice(from, next).map(sliced),
    offset: startOf(from),
    totalChars,
    truncated,
    nextOffset: truncated ? startOf(next) : null,
  };
}

export function createPageReadingUseCases(deps: PageUseCaseDeps, reads: PageReads) {
  const { markdown: codec } = deps;

  async function load(ctx: CallContext, pageId: string) {
    const page = await reads.getPage(ctx, pageId);
    const projection = codec.project(requireDoc(page));
    return { page, projection, sections: pageSections(projection, codec.blockSeparator) };
  }

  async function readPage(ctx: CallContext, input: ReadPageInput): Promise<PageRead> {
    const { page, projection, sections } = await load(ctx, input.pageId);
    const offset = input.offset ?? 0;
    if (input.section === undefined) {
      return { page, section: null, slice: sliceText(projection.markdown, offset, MAX_CHARS) };
    }
    const section =
      sectionOfHeading(sections, projection, input.section) ?? findSection(sections, input.section);
    const text = projection.markdown.slice(section.start, section.end);
    return { page, section, slice: sliceText(text, offset, MAX_CHARS) };
  }

  function outlineOf(page: PageView, projection: MarkdownProjection) {
    const sections = pageSections(projection, codec.blockSeparator);
    const shown = sections.filter((section) => section.level <= PAGE_READ_LIMITS.outlineMaxLevel);
    const outline = shown.slice(0, PAGE_READ_LIMITS.outlineMaxItems).map(toEntry);
    const outlineTruncated = shown.length > outline.length;
    return { page, outline, outlineTruncated, totalChars: projection.markdown.length };
  }

  function describeContent(page: PageView): PageOutlineView {
    const entries = kindAdapter(deps.kinds, page.kind).outline(page.doc);
    const outline = entries.slice(0, PAGE_READ_LIMITS.outlineMaxItems).map(kindEntry);
    const boards = boardsOf(page);
    return {
      page,
      outline,
      outlineTruncated: entries.length > outline.length,
      totalChars: JSON.stringify(page.doc).length,
      stylesChars: boards?.styles.length,
      notes: boards?.notes ?? [],
      links: boards?.links ?? [],
    };
  }

  function describePage(page: PageView, include?: PageInclude, offset = 0): PageOutlineView {
    const doc = docOf(page);
    if (doc === null) return describeContent(page);
    const projection = codec.project(doc);
    const base = outlineOf(page, projection);
    switch (include) {
      case undefined:
        return base;
      case OUTLINE:
        return {
          ...base,
          markdown: sliceText(projection.markdown, offset, PAGE_READ_LIMITS.previewChars),
        };
      case FULL:
        return { ...base, markdown: sliceText(projection.markdown, offset, MAX_CHARS) };
      case BLOCKS: {
        const starts = blockStarts(projection, codec.blockSeparator);
        return { ...base, blocks: blockSlice(projection, starts, offset) };
      }
    }
  }

  async function getPageOutline(ctx: CallContext, input: OutlineInput): Promise<PageOutlineView> {
    const page = await reads.getPage(ctx, input.pageId);
    const view = describePage(page, input.include ?? OUTLINE, input.offset);
    const embeds = await reads.embedSummaries(ctx.workspaceId, page);
    if (embeds.length === 0) return view;
    return { ...view, embeds };
  }

  return { readPage, getPageOutline, describePage };
}
