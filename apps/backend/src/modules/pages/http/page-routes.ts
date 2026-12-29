import {
  BLOCK_ID_PATTERN,
  HOST_LIMITS,
  MINI_APP_ACCENTS,
  PAGE_KINDS,
  PAGE_LIMITS,
  PAGE_READ_LIMITS,
  pageDocSchema,
} from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type BodyCap, refuseOversizedBody } from "../../shared/http/body-cap";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { singlePage } from "../../shared/http/list-envelope";
import { workspaceParams } from "../../shared/http/workspace-params";
import { pageBatchSchema, pageFileImportSchema } from "../application/page-batch-schema";
import { noteTextSchema, pageEditsSchema } from "../application/page-edit-schema";
import type { PageFileImport } from "../application/page-file-import";
import { bodyTooLarge } from "../application/page-rules";
import type { PageUseCases } from "../application/page-use-cases";
import type { SpaceUseCases } from "../application/space-use-cases";
import { pinRoutes } from "./pin-routes";
import {
  BASE,
  markdownWire,
  pageWire,
  pageWithEmbedsWire,
  spaceWire,
  treeItemWire,
  versionWire,
} from "./wire";

const HTTP_CREATED = 201;
const PAGES_PATH = /^\/api\/workspaces\/[^/]+\/(pages|notes)(\/|$)/;
// The request wraps the body in a few fields; the body itself is checked again after parsing.
const ENVELOPE_ALLOWANCE_BYTES = 16_384;

function pagesBodyCap(maxBodyBytes: number): BodyCap {
  return {
    path: PAGES_PATH,
    maxBytes: maxBodyBytes + ENVELOPE_ALLOWANCE_BYTES,
    tooLarge: () => bodyTooLarge(maxBodyBytes),
  };
}

const pageParams = workspaceParams.extend({ pageId: z.uuid() });
const versionParams = pageParams.extend({ version: z.coerce.number().int().min(1) });
const embedParams = pageParams.extend({ blockId: z.string().regex(BLOCK_ID_PATTERN) });
const spaceParams = workspaceParams.extend({ spaceId: z.uuid() });
const title = z.string().max(PAGE_LIMITS.titleChars);
const icon = z.string().max(PAGE_LIMITS.iconChars).nullable();
const position = z.number().int().min(0).max(PAGE_LIMITS.pagesPerWorkspace);
// Checked by the page's kind in the use case: the kind of an existing page is not known here.
const content = z.record(z.string(), z.unknown());

const createSpaceBody = z
  .object({
    name: z.string().min(1).max(PAGE_LIMITS.spaceNameChars),
    icon: icon.optional(),
    accent: z.enum(MINI_APP_ACCENTS).optional(),
  })
  .strict();
const updateSpaceBody = createSpaceBody
  .partial()
  .extend({ landingPageId: z.uuid().nullable().optional() })
  .strict();

const createPageBody = z
  .object({
    parentId: z.uuid(),
    title: title.optional(),
    icon: icon.optional(),
    kind: z.enum(PAGE_KINDS).optional(),
    doc: pageDocSchema.optional(),
    content: content.optional(),
    position: position.optional(),
  })
  .strict();
const updatePageBody = z
  .object({
    title: title.optional(),
    icon: icon.optional(),
    doc: pageDocSchema.optional(),
    content: content.optional(),
    docVersion: z.number().int().min(1).optional(),
  })
  .strict();
const movePageBody = z.object({ parentId: z.uuid(), position: position.optional() }).strict();
const searchPagesQuery = z.object({
  q: z.string().min(1).max(HOST_LIMITS.searchQueryChars),
  kind: z.enum(PAGE_KINDS).optional(),
  spaceId: z.uuid().optional(),
  underPageId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(PAGE_READ_LIMITS.searchMaxHits).optional(),
});

export interface PageRoutesDeps {
  readonly pages: PageUseCases;
  readonly spaces: SpaceUseCases;
  readonly pageImport: Pick<PageFileImport, "importPageFile">;
  readonly caller: CallerPluginOptions;
  /** The largest page body any kind stores, in bytes. */
  readonly maxBodyBytes: number;
}

/** Spaces, the page tree and the trash of one workspace. */
export function pageRoutes(deps: PageRoutesDeps) {
  const { pages, spaces, pageImport } = deps;
  const bodyCap = pagesBodyCap(deps.maxBodyBytes);
  return new Elysia()
    .onRequest(({ request }) => refuseOversizedBody(request, bodyCap))
    .use(callerPlugin(deps.caller))
    .use(pinRoutes({ spaces, caller: deps.caller }))
    .get(
      `${BASE}/spaces`,
      async ({ caller, params: { workspaceId } }) => ({
        data: (await spaces.listSpaces(inWorkspace(caller, workspaceId))).map(spaceWire),
      }),
      { params: workspaceParams },
    )
    .post(
      `${BASE}/spaces`,
      async ({ caller, params: { workspaceId }, body, set }) => {
        const space = await spaces.createSpace(inWorkspace(caller, workspaceId), body);
        set.status = HTTP_CREATED;
        return spaceWire(space);
      },
      { params: workspaceParams, body: createSpaceBody },
    )
    .get(
      `${BASE}/spaces/:spaceId`,
      async ({ caller, params: { workspaceId, spaceId } }) =>
        spaceWire(await spaces.getSpace(inWorkspace(caller, workspaceId), spaceId)),
      { params: spaceParams },
    )
    .patch(
      `${BASE}/spaces/:spaceId`,
      async ({ caller, params: { workspaceId, spaceId }, body }) =>
        spaceWire(await spaces.updateSpace(inWorkspace(caller, workspaceId), spaceId, body)),
      { params: spaceParams, body: updateSpaceBody },
    )
    .delete(
      `${BASE}/spaces/:spaceId`,
      async ({ caller, params: { workspaceId, spaceId } }) =>
        spaceWire(await spaces.deleteSpace(inWorkspace(caller, workspaceId), spaceId)),
      { params: spaceParams },
    )
    .get(
      `${BASE}/spaces/:spaceId/pages`,
      async ({ caller, params: { workspaceId, spaceId } }) => ({
        data: (await pages.listPages(inWorkspace(caller, workspaceId), spaceId)).map(treeItemWire),
      }),
      { params: spaceParams },
    )
    .get(
      `${BASE}/trash`,
      async ({ caller, params: { workspaceId } }) => ({
        data: (await pages.listTrash(inWorkspace(caller, workspaceId))).map(treeItemWire),
      }),
      { params: workspaceParams },
    )
    .post(
      `${BASE}/pages`,
      async ({ caller, params: { workspaceId }, body, set }) => {
        const page = await pages.createPage(inWorkspace(caller, workspaceId), body);
        set.status = HTTP_CREATED;
        return pageWire(page);
      },
      { params: workspaceParams, body: createPageBody },
    )
    .post(
      `${BASE}/pages/batch`,
      async ({ caller, params: { workspaceId }, body }) =>
        pages.createPages(inWorkspace(caller, workspaceId), body),
      { params: workspaceParams, body: pageBatchSchema },
    )
    .post(
      `${BASE}/pages/import`,
      async ({ caller, params: { workspaceId }, body }) =>
        pageImport.importPageFile(inWorkspace(caller, workspaceId), body),
      { params: workspaceParams, body: pageFileImportSchema },
    )
    .get(
      `${BASE}/pages/search`,
      async ({ caller, params: { workspaceId }, query }) => {
        const hits = await pages.searchPages(inWorkspace(caller, workspaceId), {
          text: query.q,
          kind: query.kind,
          spaceId: query.spaceId,
          underPageId: query.underPageId,
          limit: query.limit,
        });
        return singlePage(hits);
      },
      { params: workspaceParams, query: searchPagesQuery },
    )
    .get(
      `${BASE}/pages/:pageId`,
      async ({ caller, params: { workspaceId, pageId } }) =>
        pageWithEmbedsWire(await pages.getPageWithEmbeds(inWorkspace(caller, workspaceId), pageId)),
      { params: pageParams },
    )
    .get(
      `${BASE}/pages/:pageId/embeds/:blockId`,
      async ({ caller, params: { workspaceId, pageId, blockId } }) =>
        pages.resolveEmbed(inWorkspace(caller, workspaceId), { pageId, blockId }),
      { params: embedParams },
    )
    .patch(
      `${BASE}/pages/:pageId`,
      async ({ caller, params: { workspaceId, pageId }, body }) =>
        pageWire(await pages.updatePage(inWorkspace(caller, workspaceId), pageId, body)),
      { params: pageParams, body: updatePageBody },
    )
    .post(
      `${BASE}/pages/:pageId/move`,
      async ({ caller, params: { workspaceId, pageId }, body }) =>
        pageWire(await pages.movePage(inWorkspace(caller, workspaceId), pageId, body)),
      { params: pageParams, body: movePageBody },
    )
    .post(
      `${BASE}/pages/:pageId/archive`,
      async ({ caller, params: { workspaceId, pageId } }) =>
        pageWire(await pages.archivePage(inWorkspace(caller, workspaceId), pageId)),
      { params: pageParams },
    )
    .post(
      `${BASE}/pages/:pageId/restore`,
      async ({ caller, params: { workspaceId, pageId } }) =>
        pageWire(await pages.restorePage(inWorkspace(caller, workspaceId), pageId)),
      { params: pageParams },
    )
    .get(
      `${BASE}/pages/:pageId/versions`,
      async ({ caller, params: { workspaceId, pageId } }) => ({
        data: (await pages.listVersions(inWorkspace(caller, workspaceId), pageId)).map(versionWire),
      }),
      { params: pageParams },
    )
    .post(
      `${BASE}/pages/:pageId/versions/:version/restore`,
      async ({ caller, params: { workspaceId, pageId, version } }) =>
        pageWire(await pages.restoreVersion(inWorkspace(caller, workspaceId), pageId, version)),
      { params: versionParams },
    )
    .get(
      `${BASE}/pages/:pageId/markdown`,
      async ({ caller, params: { workspaceId, pageId } }) =>
        markdownWire(await pages.getPageMarkdown(inWorkspace(caller, workspaceId), pageId)),
      { params: pageParams },
    )
    .post(
      `${BASE}/pages/:pageId/edits`,
      async ({ caller, params: { workspaceId, pageId }, body }) =>
        markdownWire(await pages.editPage(inWorkspace(caller, workspaceId), pageId, body.edits)),
      { params: pageParams, body: z.object({ edits: pageEditsSchema }).strict() },
    )
    .post(
      `${BASE}/notes`,
      async ({ caller, params: { workspaceId }, body }) =>
        pages.appendNote(inWorkspace(caller, workspaceId), body.text),
      { params: workspaceParams, body: z.object({ text: noteTextSchema }).strict() },
    );
}
