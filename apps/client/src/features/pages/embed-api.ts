import {
  EMBED_VERSION_MODES,
  formatRef,
  type HostLinkKind,
  type LinkDirection,
  PAGE_EMBED_STATE,
  PAGE_ERROR_CODES,
  PAGE_KIND,
  pageRef,
} from "@khizana/shared/host";
import { z } from "zod";
import { type ContractResponse, contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

const embedHead = {
  blockId: z.string(),
  pageId: z.string(),
  mode: z.enum(EMBED_VERSION_MODES),
};

const shownHead = {
  ...embedHead,
  state: z.literal(PAGE_EMBED_STATE.ready),
  title: z.string(),
  version: z.number(),
  latestVersion: z.number(),
  pinned: z.boolean(),
  stale: z.boolean(),
};

const boardEmbedSchema = z.object({
  ...shownHead,
  kind: z.literal(PAGE_KIND.canvas),
  board: z.object({
    id: z.string(),
    title: z.string(),
    w: z.number(),
    h: z.number(),
    html: z.string(),
  }),
  styles: z.string(),
});

const docEmbedSchema = z.object({
  ...shownHead,
  kind: z.literal(PAGE_KIND.doc),
  section: z.object({ sectionId: z.string(), heading: z.string() }).nullable(),
  markdown: z.object({ text: z.string(), truncated: z.boolean() }),
});

const unavailableEmbedSchema = z.object({
  ...embedHead,
  state: z.literal(PAGE_EMBED_STATE.unavailable),
});

const shownEmbedSchema = z.discriminatedUnion("kind", [boardEmbedSchema, docEmbedSchema]);
const embedResolutionSchema = z.union([unavailableEmbedSchema, shownEmbedSchema]);

export type ShownEmbed = z.output<typeof shownEmbedSchema>;
export type BoardEmbed = z.output<typeof boardEmbedSchema>;
export type DocEmbed = z.output<typeof docEmbedSchema>;
export type EmbedResolution = z.output<typeof embedResolutionSchema>;

/** Why a saved embed cannot be drawn: its pinned version or its board or section is gone. */
export const EMBED_GONE_CODES = [
  PAGE_ERROR_CODES.embedVersionGone,
  PAGE_ERROR_CODES.embedTargetGone,
] as const;
export type EmbedGoneCode = (typeof EMBED_GONE_CODES)[number];

const goneSchema = z.object({ code: z.enum(EMBED_GONE_CODES) });

const embedderSchema = z.object({
  link: z.object({ id: z.string(), from: z.object({ id: z.string() }) }),
  far: z.object({ card: z.object({ title: z.string() }).nullable() }),
});
const embeddersSchema = listEnvelope(embedderSchema);
export type Embedder = z.output<typeof embedderSchema>;

const INCOMING = "incoming" satisfies LinkDirection;
const EMBEDS = "embeds" satisfies HostLinkKind;

/** The gone reason a failed resolve names; null for any other failure. */
export function embedGoneCode(response: ContractResponse<unknown>): EmbedGoneCode | null {
  return goneSchema.safeParse(response.error?.value).data?.code ?? null;
}

function pageUrl(workspaceId: string, pageId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/pages/${encodeURIComponent(pageId)}`;
}

export const embedApi = {
  resolve: (workspaceId: string, hostPageId: string, blockId: string) =>
    contractRequest(
      embedResolutionSchema,
      `${pageUrl(workspaceId, hostPageId)}/embeds/${encodeURIComponent(blockId)}`,
    ),

  /** The docs that embed this page. */
  embeddedIn: (workspaceId: string, pageId: string) =>
    contractRequest(embeddersSchema, `/api/workspaces/${encodeURIComponent(workspaceId)}/links`, {
      query: { anchor: formatRef(pageRef(pageId)), direction: INCOMING, kind: EMBEDS },
    }),
};
