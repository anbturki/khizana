import type { PageBlock, PageDoc } from "@khizana/shared/host";

/** One top-level block as an agent reads it: its id, its type and its markdown. */
export interface MarkdownBlock {
  readonly id: string;
  readonly type: string;
  /** Null when the block has no markdown form, such as a block whose app is not installed. */
  readonly markdown: string | null;
}

export interface MarkdownProjection {
  readonly blocks: readonly MarkdownBlock[];
  /** The whole body, blocks in order; a block with no markdown form shows as a marker line. */
  readonly markdown: string;
}

/** Markdown is derived from the stored editor JSON and parsed back into it; it is never stored. */
export interface PageMarkdownCodec {
  /** What `project` puts between two blocks of `markdown`. */
  readonly blockSeparator: string;
  project(doc: PageDoc): MarkdownProjection;
  /** Blocks for the markdown, every block given a fresh id from `newId`. */
  parse(markdown: string, newId: () => string): PageBlock[];
  /** False for a block a markdown round trip would lose or flatten. */
  hasLosslessForm(block: PageBlock): boolean;
}
