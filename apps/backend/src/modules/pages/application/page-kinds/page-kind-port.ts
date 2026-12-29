import type { CanvasContent, PageDoc, PageKind } from "@khizana/shared/host";

/** The content any kind stores in a page body; a kind with a new content shape widens this union. */
export type KindContent = PageDoc | CanvasContent;

export interface ContentIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

export type ContentParse =
  | { readonly ok: true; readonly content: KindContent }
  | { readonly ok: false; readonly issues: readonly ContentIssue[] };

/** Where a board sits on its canvas, and its size. */
export interface BoardFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** One heading, board or section of a page, as a reader navigates it. */
export interface OutlineEntry {
  readonly id: string;
  readonly title: string;
  readonly level: number;
  readonly charCount: number;
  /** Only for a board. */
  readonly frame?: BoardFrame;
}

/** A part of a page indexed for search on its own, so a hit names the part that matched. */
export interface KindSection {
  readonly id: string;
  readonly title: string;
  readonly text: string;
}

/**
 * What the host needs from one kind of page content. The host only ever hands an adapter content
 * that adapter parsed or read, since a page's kind never changes.
 */
export interface PageKindAdapter {
  readonly kind: PageKind;
  /** The largest body this kind stores, as JSON bytes. */
  readonly maxBytes: number;
  emptyContent(): KindContent;
  /** A body sent by a caller, with every write-time check. */
  parseContent(input: unknown): ContentParse;
  /** A body read back from storage; one that no longer parses opens as empty. */
  readStored(raw: unknown): KindContent;
  /** Plain text of the content, for search. */
  extractText(content: KindContent): string;
  outline(content: KindContent): readonly OutlineEntry[];
  /** Empty for a kind with a markdown form, which is indexed by its markdown sections instead. */
  sections(content: KindContent): readonly KindSection[];
  /** Every host file the content shows, once each. */
  fileIds(content: KindContent): readonly string[];
  /** Every khizana: reference the content mentions. */
  mentions(content: KindContent): readonly string[];
}

/** Every kind, with null for one whose adapter has not landed yet. */
export type PageKindRegistry = Readonly<Record<PageKind, PageKindAdapter | null>>;
