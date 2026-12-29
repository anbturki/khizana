import { NotFoundError } from "@anbase/errors";
import {
  DEFAULT_PAGE_KIND,
  PAGE_DOC_TYPE,
  PAGE_ERROR_CODES,
  type PageBlock,
  type PageDoc,
  type PageKind,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { type PageUseCaseDeps, type PageView, writeAccess } from "./page-deps";
import { type BodyInput, hasMarkdownForm, requireDoc } from "./page-kinds/resolve-kind";
import type { MarkdownProjection } from "./page-markdown";
import { invalid, markdownWouldLose, requireId, wrongBodyField } from "./page-rules";
import { findSection, pageSections } from "./page-sections";
import type { StoredSpace } from "./page-store";

export const PAGE_EDIT_KINDS = {
  append: "append",
  insertAfter: "insert_after",
  replaceBlock: "replace_block",
  replaceAll: "replace_all",
  replaceSection: "replace_section",
  rename: "rename",
} as const;

export type PageEdit =
  | { readonly kind: typeof PAGE_EDIT_KINDS.append; readonly markdown: string }
  | {
      readonly kind: typeof PAGE_EDIT_KINDS.insertAfter;
      readonly blockId: string;
      readonly markdown: string;
    }
  | {
      readonly kind: typeof PAGE_EDIT_KINDS.replaceBlock;
      readonly blockId: string;
      readonly markdown: string;
    }
  | { readonly kind: typeof PAGE_EDIT_KINDS.replaceAll; readonly markdown: string }
  | {
      readonly kind: typeof PAGE_EDIT_KINDS.replaceSection;
      /** A sectionId, or a heading's text. */
      readonly section: string;
      readonly markdown: string;
    }
  | { readonly kind: typeof PAGE_EDIT_KINDS.rename; readonly title: string };

export interface PageMarkdownView {
  readonly page: PageView;
  readonly projection: MarkdownProjection;
}

export interface NoteTarget {
  readonly pageId: string;
  readonly title: string;
}

export interface MarkdownPageInput {
  readonly id?: string;
  readonly parentId: string;
  readonly title?: string;
  readonly kind?: PageKind;
  /** The body of a doc page. */
  readonly markdown?: string;
  /** The body of a page of any other kind. */
  readonly content?: unknown;
}

interface PageWrites {
  readonly getPage: (ctx: CallContext, id: string) => Promise<PageView>;
  readonly createPage: (
    ctx: CallContext,
    input: BodyInput & { id?: string; parentId: string; title?: string; kind?: PageKind },
  ) => Promise<PageView>;
  readonly updatePage: (
    ctx: CallContext,
    id: string,
    input: { title?: string; doc?: PageDoc; docVersion?: number },
  ) => Promise<PageView>;
}

const BLOCK_ID_PATH = "blockId";
const MARKDOWN_FIELD = "markdown";

function noSpace(): NotFoundError {
  return new NotFoundError(
    "There is no space to note into yet.",
    undefined,
    PAGE_ERROR_CODES.noSpace,
  );
}

function indexOf(content: readonly PageBlock[], blockId: string): number {
  const index = content.findIndex((block) => block.attrs.id === blockId);
  if (index === -1) throw invalid(BLOCK_ID_PATH, "No block of this page has this id.");
  return index;
}

/** The page as markdown with block ids for agents, edits addressed by block id, and notes. */
export function createPageMarkdownUseCases(deps: PageUseCaseDeps, writes: PageWrites) {
  const { markdown: codec } = deps;

  function parse(markdown: string): PageBlock[] {
    return codec.parse(markdown, deps.newId);
  }

  function requireLossless(blocks: readonly PageBlock[]): void {
    if (!blocks.every((block) => codec.hasLosslessForm(block))) throw markdownWouldLose();
  }

  function replaceSection(
    content: readonly PageBlock[],
    section: string,
    markdown: string,
  ): readonly PageBlock[] {
    const projection = codec.project({ type: PAGE_DOC_TYPE, content: [...content] });
    const target = findSection(pageSections(projection, codec.blockSeparator), section);
    requireLossless(content.slice(target.firstBlock, target.endBlock));
    return [
      ...content.slice(0, target.firstBlock),
      ...parse(markdown),
      ...content.slice(target.endBlock),
    ];
  }

  function applyEdit(content: readonly PageBlock[], edit: PageEdit): readonly PageBlock[] {
    switch (edit.kind) {
      case PAGE_EDIT_KINDS.append:
        return [...content, ...parse(edit.markdown)];
      case PAGE_EDIT_KINDS.insertAfter: {
        const index = indexOf(content, edit.blockId) + 1;
        return [...content.slice(0, index), ...parse(edit.markdown), ...content.slice(index)];
      }
      case PAGE_EDIT_KINDS.replaceBlock: {
        const index = indexOf(content, edit.blockId);
        return [...content.slice(0, index), ...parse(edit.markdown), ...content.slice(index + 1)];
      }
      case PAGE_EDIT_KINDS.replaceAll:
        requireLossless(content);
        return parse(edit.markdown);
      case PAGE_EDIT_KINDS.replaceSection:
        return replaceSection(content, edit.section, edit.markdown);
      case PAGE_EDIT_KINDS.rename:
        return content;
    }
  }

  async function getPageMarkdown(ctx: CallContext, id: string): Promise<PageMarkdownView> {
    const page = await writes.getPage(ctx, id);
    return { page, projection: codec.project(requireDoc(page)) };
  }

  /** Applies the edits in order to the body as read now, and saves once by its version. */
  async function editPage(
    ctx: CallContext,
    id: string,
    edits: readonly PageEdit[],
  ): Promise<PageMarkdownView> {
    await writeAccess(deps, ctx);
    const page = await writes.getPage(ctx, requireId(id));
    const doc = requireDoc(page);
    const content = edits.reduce(applyEdit, doc.content);
    const rename = edits.findLast((edit) => edit.kind === PAGE_EDIT_KINDS.rename);
    const bodyEdited = edits.some((edit) => edit.kind !== PAGE_EDIT_KINDS.rename);
    const saved = await writes.updatePage(ctx, page.id, {
      title: rename?.kind === PAGE_EDIT_KINDS.rename ? rename.title : undefined,
      doc: bodyEdited ? { ...doc, content: [...content] } : undefined,
      docVersion: bodyEdited ? page.docVersion : undefined,
    });
    return { page: saved, projection: codec.project(requireDoc(saved)) };
  }

  async function noteSpace(ctx: CallContext, memberId: string): Promise<StoredSpace> {
    const spaces = await deps.pages.listLiveSpaces(ctx.workspaceId);
    const pins = await deps.pages.listPins(ctx.workspaceId, memberId);
    const pinned = pins.map((pin) => spaces.find((space) => space.id === pin)).find(Boolean);
    const space = pinned ?? spaces[0];
    if (space === undefined) throw noSpace();
    return space;
  }

  /**
   * Appends a plain-text paragraph to the member's inbox: the landing page of their first pinned
   * space, or of the workspace's oldest space when they pinned none.
   */
  async function appendNote(ctx: CallContext, text: string): Promise<NoteTarget> {
    const member = await writeAccess(deps, ctx);
    const space = await noteSpace(ctx, member.userId);
    const page = await writes.getPage(ctx, space.landingPageId ?? space.rootPageId);
    const note: PageBlock = {
      type: "paragraph",
      attrs: { id: deps.newId() },
      content: [{ type: "text", text }],
    };
    const inbox = requireDoc(page);
    const doc = { ...inbox, content: [...inbox.content, note] };
    const saved = await writes.updatePage(ctx, page.id, { doc, docVersion: page.docVersion });
    return { pageId: saved.id, title: saved.title };
  }

  /** A doc page from markdown, or a page of another kind from its content. */
  async function createPageFromMarkdown(
    ctx: CallContext,
    input: MarkdownPageInput,
  ): Promise<PageView> {
    const { markdown, ...fields } = input;
    const kind = input.kind ?? DEFAULT_PAGE_KIND;
    if (markdown !== undefined && !hasMarkdownForm(kind)) {
      throw wrongBodyField(kind, MARKDOWN_FIELD);
    }
    const doc: PageDoc | undefined =
      markdown === undefined ? undefined : { type: PAGE_DOC_TYPE, content: parse(markdown) };
    return writes.createPage(ctx, { ...fields, doc });
  }

  return { getPageMarkdown, editPage, appendNote, createPageFromMarkdown };
}
