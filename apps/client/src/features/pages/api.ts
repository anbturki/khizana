import {
  agentIdentitySchema,
  type CanvasContent,
  formatRef,
  type LinkDirection,
  MINI_APP_ACCENTS,
  type MiniAppAccent,
  PAGE_ERROR_CODES,
  PAGE_KIND,
  PAGE_KINDS,
  type PageDoc,
  type PageKind,
  pageDocSchema,
  pageRef,
  storedCanvasContentSchema,
} from "@khizana/shared/host";
import { z } from "zod";
import { type ContractResponse, contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

const crumbSchema = z.object({ id: z.string(), title: z.string(), icon: z.string().nullable() });

const treeItemSchema = crumbSchema.extend({
  spaceId: z.string(),
  parentId: z.string().nullable(),
  position: z.number(),
  kind: z.enum(PAGE_KINDS),
  archivedAt: z.string().nullable(),
  updatedAt: z.string(),
  // Optional until every api deploy sends them; the home shows "edited by" only when present.
  updatedBy: z.string().nullish(),
  updatedAgent: agentIdentitySchema.nullish().catch(null),
});

const pageFieldsSchema = treeItemSchema.extend({
  docVersion: z.number(),
  createdAt: z.string(),
  ancestors: z.array(crumbSchema),
});

const docPageSchema = pageFieldsSchema.extend({
  kind: z.literal(PAGE_KIND.doc),
  doc: pageDocSchema,
});

// Read leniently, like the api reads a stored body, so an older canvas still opens.
const boardPageSchema = pageFieldsSchema.extend({
  kind: z.literal(PAGE_KIND.canvas),
  content: storedCanvasContentSchema,
});

const pageSchema = z.discriminatedUnion("kind", [docPageSchema, boardPageSchema]);

const spaceSchema = z.object({
  id: z.string(),
  rootPageId: z.string(),
  name: z.string(),
  icon: z.string().nullable(),
  accent: z.enum(MINI_APP_ACCENTS),
  landingPageId: z.string().nullable(),
});

const conflictSchema = z.object({
  code: z.literal(PAGE_ERROR_CODES.versionConflict),
  detail: z.object({ currentVersion: z.number() }),
});

const backlinkSchema = z.object({
  link: z.object({
    id: z.string(),
    from: z.object({ app: z.string(), kind: z.string(), id: z.string() }),
  }),
  far: z.object({ card: z.object({ title: z.string() }).nullable() }),
});
const backlinksSchema = listEnvelope(backlinkSchema);
const INCOMING = "incoming" satisfies LinkDirection;

const versionSchema = z.object({ version: z.number(), actorId: z.string(), createdAt: z.string() });
const versionsSchema = z.object({ data: z.array(versionSchema) });

export type PageVersion = z.output<typeof versionSchema>;
export type Backlink = z.output<typeof backlinkSchema>;
export type PageTreeItem = z.output<typeof treeItemSchema>;
export type PageDetail = z.output<typeof pageSchema>;
export type DocPageDetail = z.output<typeof docPageSchema>;
export type BoardPageDetail = z.output<typeof boardPageSchema>;
export type Space = z.output<typeof spaceSchema>;

/** A page body as it is saved: editor JSON for a doc, boards for a canvas. */
export type PageBodyValue = PageDoc | CanvasContent;

export interface PageContentPatch {
  readonly title?: string;
  readonly doc?: PageDoc;
  readonly content?: CanvasContent;
  readonly docVersion?: number;
}

export interface NewPage {
  readonly parentId: string;
  readonly title?: string;
  readonly kind?: PageKind;
  /** A canvas only; left out, the api starts the page with one blank board. */
  readonly content?: CanvasContent;
}

export interface SpaceSettings {
  readonly name?: string;
  readonly icon?: string | null;
  readonly accent?: MiniAppAccent;
  readonly landingPageId?: string | null;
}

export interface PageMove {
  readonly parentId: string;
  readonly position?: number;
}

const spacesSchema = z.object({ data: z.array(spaceSchema) });
const treeSchema = z.object({ data: z.array(treeItemSchema) });

function workspaceRoot(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}`;
}

function pageUrl(workspaceId: string, pageId: string): string {
  return `${workspaceRoot(workspaceId)}/pages/${encodeURIComponent(pageId)}`;
}

function pinsUrl(workspaceId: string): string {
  return `${workspaceRoot(workspaceId)}/space-pins`;
}

/** The body in the field its kind travels in, saved over `docVersion`. */
export function bodyPatch(body: PageBodyValue, docVersion: number): PageContentPatch {
  if ("boards" in body) return { content: body, docVersion };
  return { doc: body, docVersion };
}

/** The version the server holds when a save lost to another write; null for any other failure. */
export function conflictVersion(response: ContractResponse<unknown>): number | null {
  const parsed = conflictSchema.safeParse(response.error?.value);
  return parsed.success ? parsed.data.detail.currentVersion : null;
}

export const pagesApi = {
  spaces: (workspaceId: string) =>
    contractRequest(spacesSchema, `${workspaceRoot(workspaceId)}/spaces`),

  createSpace: (workspaceId: string, name: string) =>
    contractRequest(spaceSchema, `${workspaceRoot(workspaceId)}/spaces`, {
      method: "POST",
      body: { name },
    }),

  tree: (workspaceId: string, spaceId: string) =>
    contractRequest(
      treeSchema,
      `${workspaceRoot(workspaceId)}/spaces/${encodeURIComponent(spaceId)}/pages`,
    ),

  page: (workspaceId: string, pageId: string) =>
    contractRequest(pageSchema, pageUrl(workspaceId, pageId)),

  createPage: (workspaceId: string, page: NewPage) =>
    contractRequest(pageSchema, `${workspaceRoot(workspaceId)}/pages`, {
      method: "POST",
      body: page,
    }),

  update: (workspaceId: string, pageId: string, patch: PageContentPatch) =>
    contractRequest(pageSchema, pageUrl(workspaceId, pageId), { method: "PATCH", body: patch }),

  move: (workspaceId: string, pageId: string, move: PageMove) =>
    contractRequest(pageSchema, `${pageUrl(workspaceId, pageId)}/move`, {
      method: "POST",
      body: move,
    }),

  archive: (workspaceId: string, pageId: string) =>
    contractRequest(pageSchema, `${pageUrl(workspaceId, pageId)}/archive`, { method: "POST" }),

  restore: (workspaceId: string, pageId: string) =>
    contractRequest(pageSchema, `${pageUrl(workspaceId, pageId)}/restore`, { method: "POST" }),

  trash: (workspaceId: string) =>
    contractRequest(treeSchema, `${workspaceRoot(workspaceId)}/trash`),

  updateSpace: (workspaceId: string, spaceId: string, settings: SpaceSettings) =>
    contractRequest(
      spaceSchema,
      `${workspaceRoot(workspaceId)}/spaces/${encodeURIComponent(spaceId)}`,
      { method: "PATCH", body: settings },
    ),

  deleteSpace: (workspaceId: string, spaceId: string) =>
    contractRequest(
      spaceSchema,
      `${workspaceRoot(workspaceId)}/spaces/${encodeURIComponent(spaceId)}`,
      { method: "DELETE" },
    ),

  versions: (workspaceId: string, pageId: string) =>
    contractRequest(versionsSchema, `${pageUrl(workspaceId, pageId)}/versions`),

  restoreVersion: (workspaceId: string, pageId: string, version: number) =>
    contractRequest(pageSchema, `${pageUrl(workspaceId, pageId)}/versions/${version}/restore`, {
      method: "POST",
    }),

  backlinks: (workspaceId: string, pageId: string) =>
    contractRequest(backlinksSchema, `${workspaceRoot(workspaceId)}/links`, {
      query: { anchor: formatRef(pageRef(pageId)), direction: INCOMING },
    }),

  pins: (workspaceId: string) => contractRequest(spacesSchema, pinsUrl(workspaceId)),

  pin: (workspaceId: string, spaceId: string) =>
    contractRequest(spacesSchema, `${pinsUrl(workspaceId)}/${encodeURIComponent(spaceId)}`, {
      method: "PUT",
    }),

  unpin: (workspaceId: string, spaceId: string) =>
    contractRequest(spacesSchema, `${pinsUrl(workspaceId)}/${encodeURIComponent(spaceId)}`, {
      method: "DELETE",
    }),

  reorderPins: (workspaceId: string, spaceIds: readonly string[]) =>
    contractRequest(spacesSchema, pinsUrl(workspaceId), { method: "PUT", body: { spaceIds } }),
};
