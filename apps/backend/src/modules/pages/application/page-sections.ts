import { type BlockType, PAGE_READ_LIMITS } from "@khizana/shared/host";
import type { MarkdownBlock, MarkdownProjection } from "./page-markdown";
import { ambiguousSection, unknownSection } from "./page-rules";

const HEADING = "heading" satisfies BlockType;
const HEADING_OPENER = /^(#{1,6})[ \t]+/;
const CLOSING_MARK = "#";
const INLINE_SPACE = /[ \t]/;
const NON_WORD_RUN = /[^\p{L}\p{N}]+/gu;
const EDGE_DASHES = /^-+|-+$/g;
const SLUG_JOIN = "-";
const PATH_JOIN = "/";
const FALLBACK_SLUG = "section";

/** The underscore never appears in a heading's slug, so it cannot collide. */
const TOP_SECTION_ID = "_top";
const TOP_LEVEL = 0;

/**
 * One heading of a page's markdown and what follows it. Offsets index the page's markdown;
 * blocks index its top-level blocks. The section runs to the next heading of the same or a
 * higher level, so it holds its subsections; its own text stops at the next heading of any level.
 */
export interface PageSection {
  readonly sectionId: string;
  /** Empty for the text above the first heading. */
  readonly heading: string;
  /** Zero for the text above the first heading. */
  readonly level: number;
  /** The headings this one sits under, outermost first. */
  readonly parents: readonly string[];
  readonly start: number;
  readonly ownEnd: number;
  readonly end: number;
  readonly firstBlock: number;
  readonly endBlock: number;
}

interface HeadingBlock {
  readonly index: number;
  readonly level: number;
  readonly text: string;
}

interface OpenHeading {
  readonly level: number;
  readonly text: string;
  readonly sectionId: string;
}

function lineEnd(markdown: string, from: number, separator: string): number {
  const at = markdown.indexOf(separator, from);
  return at === -1 ? markdown.length : at;
}

export function blockStarts(projection: MarkdownProjection, separator: string): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const block of projection.blocks) {
    starts.push(cursor);
    const end =
      block.markdown === null
        ? lineEnd(projection.markdown, cursor, separator)
        : cursor + block.markdown.length;
    cursor = end + separator.length;
  }
  return starts;
}

/**
 * A heading's text without its optional closing `#` run, which counts only after a space.
 * Scanned by hand: a regex for it backtracks quadratically on a long run of spaces.
 */
export function withoutClosingMarks(raw: string): string {
  const text = raw.trimEnd();
  let start = text.length;
  while (start > 0 && text[start - 1] === CLOSING_MARK) start -= 1;
  if (start === text.length) return text.trim();
  if (start === 0) return "";
  if (!INLINE_SPACE.test(text[start - 1] ?? "")) return text.trim();
  return text.slice(0, start).trim();
}

function headingOf(block: MarkdownBlock, index: number): HeadingBlock | null {
  if (block.type !== HEADING || block.markdown === null) return null;
  const opener = HEADING_OPENER.exec(block.markdown);
  if (opener === null) return null;
  const text = withoutClosingMarks(block.markdown.slice(opener[0].length));
  return { index, level: opener[1]?.length ?? 1, text };
}

function slugOf(text: string): string {
  const words = text.normalize("NFKC").toLowerCase().replace(NON_WORD_RUN, SLUG_JOIN);
  const slug = words
    .replace(EDGE_DASHES, "")
    .slice(0, PAGE_READ_LIMITS.headingSlugChars)
    .replace(EDGE_DASHES, "");
  return slug === "" ? FALLBACK_SLUG : slug;
}

interface SlugClaims {
  readonly used: Set<string>;
  /** The copy number to try next for each base, so repeats of one heading stay linear. */
  readonly nextCopy: Map<string, number>;
}

function claim(claims: SlugClaims, base: string): string {
  let copy = claims.nextCopy.get(base) ?? 1;
  let candidate = copy === 1 ? base : `${base}${SLUG_JOIN}${copy}`;
  while (claims.used.has(candidate)) {
    copy += 1;
    candidate = `${base}${SLUG_JOIN}${copy}`;
  }
  claims.nextCopy.set(base, copy + 1);
  claims.used.add(candidate);
  return candidate;
}

/** For each heading, the block of the next heading at its level or above, in one pass. */
function sectionEnds(headings: readonly HeadingBlock[], blockCount: number): number[] {
  const ends: number[] = new Array(headings.length);
  const later: HeadingBlock[] = [];
  for (let order = headings.length - 1; order >= 0; order -= 1) {
    const heading = headings[order];
    if (heading === undefined) continue;
    while ((later.at(-1)?.level ?? 0) > heading.level) later.pop();
    ends[order] = later.at(-1)?.index ?? blockCount;
    later.push(heading);
  }
  return ends;
}

/** The page's sections in reading order; their own text, joined, is the whole markdown. */
export function pageSections(projection: MarkdownProjection, separator: string): PageSection[] {
  const { blocks, markdown } = projection;
  const starts = blockStarts(projection, separator);
  const startOf = (index: number) => starts[index] ?? markdown.length;
  const headings = blocks.flatMap((block, index) => headingOf(block, index) ?? []);
  const firstHeading = headings[0]?.index ?? blocks.length;
  const sections: PageSection[] = [];
  if (firstHeading > 0) {
    const end = startOf(firstHeading);
    sections.push({
      sectionId: TOP_SECTION_ID,
      heading: "",
      level: TOP_LEVEL,
      parents: [],
      start: 0,
      ownEnd: end,
      end,
      firstBlock: 0,
      endBlock: firstHeading,
    });
  }
  const claims: SlugClaims = { used: new Set(), nextCopy: new Map() };
  const ends = sectionEnds(headings, blocks.length);
  const open: OpenHeading[] = [];
  headings.forEach((heading, order) => {
    while ((open.at(-1)?.level ?? TOP_LEVEL) >= heading.level) open.pop();
    const parent = open.at(-1);
    const slug = slugOf(heading.text);
    const sectionId = claim(
      claims,
      parent === undefined ? slug : parent.sectionId + PATH_JOIN + slug,
    );
    const ownEndBlock = headings[order + 1]?.index ?? blocks.length;
    const endBlock = ends[order] ?? blocks.length;
    sections.push({
      sectionId,
      heading: heading.text,
      level: heading.level,
      parents: open.map((above) => above.text),
      start: startOf(heading.index),
      ownEnd: startOf(ownEndBlock),
      end: startOf(endBlock),
      firstBlock: heading.index,
      endBlock,
    });
    open.push({ level: heading.level, text: heading.text, sectionId });
  });
  return sections;
}

/** The section a heading opens, by the heading block's id, which survives a rename. */
export function sectionOfHeading(
  sections: readonly PageSection[],
  projection: MarkdownProjection,
  blockId: string,
): PageSection | null {
  const opens = (section: PageSection) => projection.blocks[section.firstBlock]?.id === blockId;
  return sections.find((section) => section.level > TOP_LEVEL && opens(section)) ?? null;
}

/** A section by its id, or else by its heading's text, ignoring case. */
export function findSection(sections: readonly PageSection[], ref: string): PageSection {
  const byId = sections.find((section) => section.sectionId === ref);
  if (byId !== undefined) return byId;
  const wanted = ref.trim().toLowerCase();
  const named = sections.filter(
    (section) => section.heading !== "" && section.heading.toLowerCase() === wanted,
  );
  if (named.length > 1) throw ambiguousSection();
  const [match] = named;
  if (match === undefined) throw unknownSection();
  return match;
}
