import {
  AGENT_CLIENT_KINDS,
  type AgentIdentity,
  canvasLinkSchema,
  canvasNoteSchema,
  EMBED_VERSION_MODES,
  PAGE_EMBED_STATES,
  PAGE_KINDS,
  PAGE_RESOURCE_KIND,
  PLATFORM_APP,
  REF_URI_SCHEME,
} from "@khizana/shared/host";
import { z } from "zod";
import type { PageTreeItem } from "../../../pages/application/page-deps";
import type { PageOutlineView } from "../../../pages/application/page-reading-use-cases";
import { isoOrNull } from "./tool-params";

export const uuidParam = z.uuid();
export const kindField = z.enum(PAGE_KINDS);
/** The content of a page that is not a doc; its kind's shape is checked by the use case. */
export const contentField = z.record(z.string(), z.unknown());

const blockItem = z.object({
  id: z.string(),
  type: z.string(),
  markdown: z.string().nullable(),
  charCount: z.number(),
  tooLarge: z.boolean(),
});

const crumbItem = z.object({ id: z.string(), title: z.string() });

export const agentItem = z.object({ kind: z.enum(AGENT_CLIENT_KINDS), name: z.string() });

/** The agent that created and last edited a page; absent when a person did it in the app. */
export const authorshipFields = {
  createdAgent: agentItem.optional(),
  updatedAgent: agentItem.optional(),
};

export function compactAgent(agent: AgentIdentity | null) {
  if (agent === null) return undefined;
  return { kind: agent.kind, name: agent.name };
}

export function authorshipOf(item: Pick<PageTreeItem, "createdAgent" | "updatedAgent">) {
  return {
    createdAgent: compactAgent(item.createdAgent),
    updatedAgent: compactAgent(item.updatedAgent),
  };
}

const embedItem = z.object({
  blockId: z.string(),
  pageId: z.string(),
  target: z.string().nullable(),
  mode: z.enum(EMBED_VERSION_MODES),
  version: z.number().nullable(),
  state: z.enum(PAGE_EMBED_STATES),
  kind: kindField.optional(),
  title: z.string().optional(),
  latestVersion: z.number().optional(),
  stale: z.boolean().optional(),
});

/** How an embed reads in a doc's markdown, one line that never carries its content. */
export const EMBED_SYNTAX =
  `![embed](${REF_URI_SCHEME}:${PLATFORM_APP}/${PAGE_RESOURCE_KIND}/<pageId>?version=<n> ` +
  '"<board id or heading block id>")';

export const sliceFields = {
  offset: z.number(),
  totalChars: z.number(),
  truncated: z.boolean(),
  nextOffset: z.number().nullable(),
};

const frameItem = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });

export const outlineItem = z.object({
  sectionId: z.string(),
  heading: z.string(),
  level: z.number(),
  charCount: z.number(),
  frame: frameItem.optional(),
});

export const outlineOutput = z.object({
  id: z.string(),
  spaceId: z.string(),
  parentId: z.string().nullable(),
  title: z.string(),
  kind: kindField,
  docVersion: z.number(),
  archivedAt: z.string().nullable(),
  ...authorshipFields,
  path: z.array(crumbItem),
  outline: z.array(outlineItem),
  outlineTruncated: z.boolean(),
  markdown: z.string().optional(),
  blocks: z.array(blockItem).optional(),
  stylesChars: z.number().optional(),
  notes: z.array(canvasNoteSchema).optional(),
  links: z.array(canvasLinkSchema).optional(),
  embeds: z.array(embedItem).optional(),
  ...sliceFields,
});

function sliceOf(view: PageOutlineView) {
  const slice = view.markdown ?? view.blocks;
  return {
    offset: slice?.offset ?? 0,
    totalChars: slice?.totalChars ?? view.totalChars,
    truncated: slice?.truncated ?? false,
    nextOffset: slice?.nextOffset ?? null,
  };
}

export function toOutline(view: PageOutlineView) {
  const { page } = view;
  return {
    id: page.id,
    spaceId: page.spaceId,
    parentId: page.parentId,
    title: page.title,
    kind: page.kind,
    docVersion: page.docVersion,
    archivedAt: isoOrNull(page.archivedAt),
    ...authorshipOf(page),
    path: page.ancestors.map((crumb) => ({ id: crumb.id, title: crumb.title })),
    outline: [...view.outline],
    outlineTruncated: view.outlineTruncated,
    markdown: view.markdown?.text,
    blocks: view.blocks === undefined ? undefined : [...view.blocks.items],
    stylesChars: view.stylesChars,
    notes: view.notes === undefined ? undefined : [...view.notes],
    links: view.links === undefined ? undefined : [...view.links],
    embeds: view.embeds === undefined ? undefined : [...view.embeds],
    ...sliceOf(view),
  };
}
