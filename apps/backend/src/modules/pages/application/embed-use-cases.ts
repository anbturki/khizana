import { NotFoundError } from "@anbase/errors";
import {
  type CanvasContent,
  EMBED_VERSION_MODE,
  type EmbedVersionMode,
  PAGE_DOC_TYPE,
  PAGE_EMBED_STATE,
  PAGE_KIND,
  PAGE_READ_LIMITS,
  type PageDoc,
  type PageEmbed,
  type PageEmbedAttrs,
  type PageKind,
  pageEmbeds,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { embedTargetGone, embedVersionGone } from "./embed-rules";
import type { PageUseCaseDeps, PageView } from "./page-deps";
import type { KindContent } from "./page-kinds/page-kind-port";
import { docOf, requireBoards, requireDoc } from "./page-kinds/resolve-kind";
import { isLive } from "./page-rules";
import { type PageSection, pageSections, sectionOfHeading } from "./page-sections";
import type { PageHead, StoredPage } from "./page-store";
import { sliceText, type TextSlice } from "./text-slice";

/** An embed as stored, never expanded: what a resolved doc shows for the embeds inside it. */
export interface EmbedPlaceholder {
  readonly blockId: string;
  readonly pageId: string;
  readonly target: string | null;
  readonly mode: EmbedVersionMode;
  /** The pinned version; null for a latest embed. */
  readonly version: number | null;
}

export type EmbedSummary =
  | (EmbedPlaceholder & { readonly state: typeof PAGE_EMBED_STATE.unavailable })
  | (EmbedPlaceholder & {
      readonly state: typeof PAGE_EMBED_STATE.ready;
      readonly kind: PageKind;
      readonly title: string;
      readonly latestVersion: number;
      readonly stale: boolean;
    });

interface EmbedHead {
  readonly blockId: string;
  readonly pageId: string;
  readonly mode: EmbedVersionMode;
}

export interface UnavailableEmbed extends EmbedHead {
  readonly state: typeof PAGE_EMBED_STATE.unavailable;
}

interface ShownEmbed extends EmbedHead {
  readonly state: typeof PAGE_EMBED_STATE.ready;
  readonly title: string;
  /** The version shown: the pinned one, or the newest. */
  readonly version: number;
  readonly latestVersion: number;
  readonly pinned: boolean;
  readonly stale: boolean;
}

export interface BoardEmbed extends ShownEmbed {
  readonly kind: typeof PAGE_KIND.canvas;
  readonly board: {
    readonly id: string;
    readonly title: string;
    readonly w: number;
    readonly h: number;
    readonly html: string;
  };
  readonly styles: string;
}

export interface DocEmbed extends ShownEmbed {
  readonly kind: typeof PAGE_KIND.doc;
  /** Null when the embed shows the whole page. */
  readonly section: { readonly sectionId: string; readonly heading: string } | null;
  readonly markdown: TextSlice;
  readonly embeds: readonly EmbedPlaceholder[];
}

export type EmbedResolution = UnavailableEmbed | BoardEmbed | DocEmbed;

export interface ResolveEmbedInput {
  /** The doc page that holds the embed. */
  readonly pageId: string;
  readonly blockId: string;
}

export interface PageWithEmbeds {
  readonly page: PageView;
  readonly embeds: readonly EmbedSummary[];
}

interface EmbedReads {
  readonly getPage: (ctx: CallContext, id: string) => Promise<PageView>;
}

interface ShownBody {
  readonly version: number;
  readonly doc: KindContent;
}

function toPlaceholder({ attrs }: PageEmbed): EmbedPlaceholder {
  return {
    blockId: attrs.id,
    pageId: attrs.page,
    target: attrs.target ?? null,
    mode: attrs.mode,
    version: attrs.version ?? null,
  };
}

function summaryOf(embed: PageEmbed, head: PageHead | undefined): EmbedSummary {
  const placeholder = toPlaceholder(embed);
  if (head === undefined || !isLive(head)) {
    return { ...placeholder, state: PAGE_EMBED_STATE.unavailable };
  }
  const shown = placeholder.version ?? head.docVersion;
  return {
    ...placeholder,
    state: PAGE_EMBED_STATE.ready,
    kind: head.kind,
    title: head.title,
    latestVersion: head.docVersion,
    stale: shown < head.docVersion,
  };
}

function boardPart(content: CanvasContent, target: string | null) {
  const board =
    target === null ? content.boards[0] : content.boards.find((one) => one.id === target);
  if (board === undefined) throw embedTargetGone(target);
  const { id, title, w, h, html } = board;
  return { board: { id, title, w, h, html }, styles: content.styles };
}

/**
 * Embeds resolve one level deep: a doc shown in an embed lists its own embeds as placeholders
 * and its markdown keeps them as their one-line reference, so no chain or cycle is ever followed.
 */
export function createEmbedUseCases(deps: PageUseCaseDeps, reads: EmbedReads) {
  const { pages, markdown: codec } = deps;

  function docPart(doc: PageDoc, target: string | null) {
    const projection = codec.project(doc);
    if (target === null) return shownDoc(doc.content, projection.markdown, null);
    const sections = pageSections(projection, codec.blockSeparator);
    const section = sectionOfHeading(sections, projection, target);
    if (section === null) throw embedTargetGone(target);
    const blocks = doc.content.slice(section.firstBlock, section.endBlock);
    return shownDoc(blocks, projection.markdown.slice(section.start, section.end), section);
  }

  async function shownBody(
    workspaceId: string,
    target: StoredPage,
    attrs: PageEmbedAttrs,
  ): Promise<ShownBody> {
    const version = attrs.version ?? target.docVersion;
    if (version === target.docVersion) return { version, doc: target.doc };
    const kept = await pages.findVersion(workspaceId, target.id, version);
    if (kept === null) throw embedVersionGone(version);
    return { version, doc: kept.doc };
  }

  async function resolveAttrs(
    workspaceId: string,
    attrs: PageEmbedAttrs,
  ): Promise<EmbedResolution> {
    const head = { blockId: attrs.id, pageId: attrs.page, mode: attrs.mode };
    const target = await pages.findPage(workspaceId, attrs.page);
    if (target === null || !isLive(target)) return { ...head, state: PAGE_EMBED_STATE.unavailable };
    const shown = await shownBody(workspaceId, target, attrs);
    const base = {
      ...head,
      state: PAGE_EMBED_STATE.ready,
      title: target.title,
      version: shown.version,
      latestVersion: target.docVersion,
      pinned: attrs.mode === EMBED_VERSION_MODE.pinned,
      stale: shown.version < target.docVersion,
    };
    const body = { kind: target.kind, doc: shown.doc };
    const targetId = attrs.target ?? null;
    if (target.kind === PAGE_KIND.doc) {
      return { ...base, kind: target.kind, ...docPart(requireDoc(body), targetId) };
    }
    return { ...base, kind: target.kind, ...boardPart(requireBoards(body), targetId) };
  }

  /** The host page is read as the caller, so membership and the workspace bound the target too. */
  async function resolveEmbed(
    ctx: CallContext,
    input: ResolveEmbedInput,
  ): Promise<EmbedResolution> {
    const host = await reads.getPage(ctx, input.pageId);
    const embed = pageEmbeds(requireDoc(host)).find((one) => one.attrs.id === input.blockId);
    if (embed === undefined) throw new NotFoundError();
    return resolveAttrs(ctx.workspaceId, embed.attrs);
  }

  /** Only after a read that checked membership: what each embed of a doc shows, without bodies. */
  async function embedSummaries(workspaceId: string, page: PageView): Promise<EmbedSummary[]> {
    const doc = docOf(page);
    const embeds = doc === null ? [] : pageEmbeds(doc);
    if (embeds.length === 0) return [];
    const ids = [...new Set(embeds.map((embed) => embed.attrs.page))];
    const heads = new Map((await pages.findHeads(workspaceId, ids)).map((one) => [one.id, one]));
    return embeds.map((embed) => summaryOf(embed, heads.get(embed.attrs.page)));
  }

  async function getPageWithEmbeds(ctx: CallContext, id: string): Promise<PageWithEmbeds> {
    const page = await reads.getPage(ctx, id);
    return { page, embeds: await embedSummaries(ctx.workspaceId, page) };
  }

  return { resolveEmbed, getPageWithEmbeds, embedSummaries };
}

function shownDoc(blocks: PageDoc["content"], text: string, section: PageSection | null) {
  return {
    section: section === null ? null : { sectionId: section.sectionId, heading: section.heading },
    markdown: sliceText(text, 0, PAGE_READ_LIMITS.embedChars),
    embeds: pageEmbeds({ type: PAGE_DOC_TYPE, content: blocks }).map(toPlaceholder),
  };
}
