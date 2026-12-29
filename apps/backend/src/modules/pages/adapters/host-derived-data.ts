import type { MentionEntry } from "@khizana/host-sdk";
import {
  type ContentLinkKind,
  formatRef,
  type HostLimits,
  PAGE_READ_LIMITS,
  PAGE_RESOURCE_KIND,
  type PageDoc,
  PLATFORM_APP,
  pageEmbeds,
  pageRef,
  parseRef,
  type SearchLanguage,
  type TargetState,
} from "@khizana/shared/host";
import type { AppFileUseCases } from "../../files/core/use-case-types";
import type { ReferenceUseCases } from "../../references/core/use-cases";
import type { SearchUseCases } from "../../search/core/use-cases";
import type { CallContext } from "../../shared/call-context";
import type { DerivedSource, PageDerivedData } from "../application/page-derived";
import type { PageKindAdapter, PageKindRegistry } from "../application/page-kinds/page-kind-port";
import { docOf, kindAdapter } from "../application/page-kinds/resolve-kind";
import type { PageMarkdownCodec } from "../application/page-markdown";
import { UNTITLED_PAGE } from "../application/page-rules";
import { pageSections } from "../application/page-sections";

const MENTIONS = "mentions" satisfies ContentLinkKind;
const EMBEDS = "embeds" satisfies ContentLinkKind;
const SEARCH_LANGUAGE = "simple" satisfies SearchLanguage;
const TARGET_STATE = { live: "live", deleted: "deleted" } as const satisfies Record<
  TargetState,
  TargetState
>;

export interface HostDerivedDataDeps {
  readonly references: Pick<ReferenceUseCases, "syncMentions" | "tombstoneTarget">;
  readonly search: Pick<SearchUseCases, "writeDocument" | "writeSections" | "removeDocument">;
  readonly markdown: PageMarkdownCodec;
  readonly files: Pick<AppFileUseCases, "findAppFile" | "attachFile" | "listAppFiles">;
  readonly limits: Pick<HostLimits, "mentionsPerSync"> & { readonly filesPerPage: number };
  readonly kinds: PageKindRegistry;
}

function own(id: string) {
  return { kind: PAGE_RESOURCE_KIND, id };
}

function markdownSections(codec: PageMarkdownCodec, doc: PageDoc, title: string) {
  const projection = codec.project(doc);
  return pageSections(projection, codec.blockSeparator).map((section) => ({
    sectionId: section.sectionId,
    title: section.heading === "" ? title : section.heading,
    body: projection.markdown.slice(section.start, section.ownEnd),
  }));
}

function partSections(adapter: PageKindAdapter, source: DerivedSource, title: string) {
  return adapter.sections(source.doc).map((part) => ({
    sectionId: part.id,
    title: part.title === "" ? title : part.title,
    body: part.text,
  }));
}

/** A doc is indexed by its markdown headings; any other kind by the parts its adapter names. */
function sectionsOf(
  codec: PageMarkdownCodec,
  adapter: PageKindAdapter,
  source: DerivedSource,
  title: string,
) {
  const doc = docOf(source);
  const sections =
    doc === null ? partSections(adapter, source, title) : markdownSections(codec, doc, title);
  return sections.slice(0, PAGE_READ_LIMITS.sectionsIndexed);
}

function embedEntries(source: DerivedSource): MentionEntry[] {
  const doc = docOf(source);
  if (doc === null) return [];
  return pageEmbeds(doc).map((embed) => ({ to: pageRef(embed.attrs.page), kind: EMBEDS }));
}

// A page both embedded and mentioned links once, as an embed, so its backlinks list the doc once.
function contentLinks(adapter: PageKindAdapter, source: DerivedSource, max: number) {
  const embeds = embedEntries(source);
  const embedded = new Set(embeds.map((entry) => formatRef(entry.to)));
  const mentions = adapter.mentions(source.doc).flatMap((uri): MentionEntry[] => {
    const to = parseRef(uri);
    if (to === null || embedded.has(formatRef(to))) return [];
    return [{ to, kind: MENTIONS }];
  });
  return [...embeds, ...mentions].slice(0, max);
}

/** Pages reach the link graph, search and files through the same use cases an app's ports call. */
export function createHostDerivedData(deps: HostDerivedDataDeps): PageDerivedData {
  const { references, search, files, limits, markdown, kinds } = deps;

  // Only a file uploaded for pages and not yet attached anywhere joins this page; a file id
  // pasted from elsewhere is left alone rather than failing a save that already committed.
  async function attachFiles(ctx: CallContext, pageId: string, fileIds: readonly string[]) {
    const attached = new Set(
      (await files.listAppFiles(ctx, PLATFORM_APP, own(pageId))).map((file) => file.id),
    );
    const fresh = fileIds.filter((fileId) => !attached.has(fileId)).slice(0, limits.filesPerPage);
    for (const fileId of fresh) {
      const file = await files.findAppFile(ctx, PLATFORM_APP, fileId);
      if (file === null || file.record !== null) continue;
      await files.attachFile(ctx, PLATFORM_APP, fileId, own(pageId));
    }
  }

  async function saved(ctx: CallContext, source: DerivedSource): Promise<void> {
    const adapter = kindAdapter(kinds, source.kind);
    await references.syncMentions(ctx, PLATFORM_APP, {
      from: own(source.id),
      entries: contentLinks(adapter, source, limits.mentionsPerSync),
    });
    const title = source.title === "" ? UNTITLED_PAGE : source.title;
    await search.writeDocument(ctx, PLATFORM_APP, {
      ...own(source.id),
      title,
      body: adapter.extractText(source.doc),
      tags: [],
      language: SEARCH_LANGUAGE,
      updatedAt: source.updatedAt,
    });
    await search.writeSections(ctx, PLATFORM_APP, {
      ...own(source.id),
      tags: [],
      language: SEARCH_LANGUAGE,
      updatedAt: source.updatedAt,
      sections: sectionsOf(markdown, adapter, source, title),
    });
    await attachFiles(ctx, source.id, adapter.fileIds(source.doc));
  }

  async function setTargetState(ctx: CallContext, pageId: string, state: TargetState) {
    await references.tombstoneTarget(ctx, PLATFORM_APP, { target: own(pageId), state });
  }

  return {
    saved,
    async archived(ctx, pageIds) {
      for (const pageId of pageIds) {
        await search.removeDocument(ctx, PLATFORM_APP, own(pageId));
        await setTargetState(ctx, pageId, TARGET_STATE.deleted);
      }
    },
    async restored(ctx, sources) {
      for (const source of sources) {
        await setTargetState(ctx, source.id, TARGET_STATE.live);
        await saved(ctx, source);
      }
    },
  };
}
