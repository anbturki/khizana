import type { CallContext } from "../../shared/call-context";

export interface PageSectionQuery {
  readonly text: string;
  /** Absent: every page; empty: none. */
  readonly pageIds?: readonly string[];
  readonly updatedAfter?: Date;
  readonly limit: number;
}

export interface PageSectionCandidate {
  readonly pageId: string;
  readonly sectionId: string;
  /** Plain text around the match. */
  readonly snippet: string;
}

/** The workspace search index, asked for heading sections of pages, best match first. */
export interface PageSectionSearch {
  query(ctx: CallContext, query: PageSectionQuery): Promise<readonly PageSectionCandidate[]>;
}
