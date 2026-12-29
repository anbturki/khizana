import type { CanvasContent, MiniAppAccent, PageKind } from "@khizana/shared/host";
import type { CanvasEdit } from "../../modules/pages/application/canvas-edit-schema";
import type { PageEdit } from "../../modules/pages/application/page-markdown-use-cases";

/** The markdown mention of another example page, named by its key. */
export type MentionOf = (key: string) => string;

export interface ExamplePage {
  /** Unique across every space, so a page in one space can mention a page in another. */
  readonly key: string;
  readonly title: string;
  /** The key of a page earlier in the same space; absent puts the page under the space root. */
  readonly parent?: string;
  /** A doc page's markdown; absent leaves the page empty. */
  readonly body?: (mention: MentionOf) => string;
  /** A canvas page's boards, required for that kind. */
  readonly content?: CanvasContent;
  readonly archived?: boolean;
  /** Each entry is one later save of a doc, so the page's history keeps one version per entry. */
  readonly revisions?: readonly (readonly PageEdit[])[];
  /** Each entry is one later save of a canvas's boards. */
  readonly canvasRevisions?: readonly (readonly CanvasEdit[])[];
}

export interface ExampleSpace {
  readonly name: string;
  readonly icon: string;
  readonly accent: MiniAppAccent;
  /** Pages are created kind by kind, each list in order: a page may mention only pages before it. */
  readonly pages: Partial<Record<PageKind, readonly ExamplePage[]>>;
}
