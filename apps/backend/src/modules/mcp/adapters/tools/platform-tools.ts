import type { ResolvedRef } from "@khizana/host-sdk";
import {
  ACTOR_KINDS,
  AUDIT_RESULTS,
  AUDIT_SOURCES,
  agentIdentitySchema,
  EFFECTIVE_STATUSES,
  formatRef,
  type HostLimits,
  LINK_DIRECTIONS,
  OPERATION_ACCESS,
  PLATFORM_APP,
  VIEWER_STATES,
  WORKSPACE_ROLES,
} from "@khizana/shared/host";
import { z } from "zod";
import type { ActivityUseCases } from "../../../audit/core/activity-use-cases";
import type { InstallationUseCases } from "../../../mini-apps/core/installation-use-cases";
import type { ReferenceUseCases } from "../../../references/core/use-cases";
import type { SearchUseCases } from "../../../search/core/use-cases";
import { linkKindParam } from "../../../shared/http/link-kind-param";
import { refParam } from "../../../shared/http/ref-param";
import { cursorParam } from "../../../shared/http/request-input";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { confirmParam, FILTER_MAX_VALUES, filterList, instant } from "./tool-params";

export const PLATFORM_TOOL_NAMES = {
  whoami: "platform_whoami",
  listMiniApps: "platform_list_mini_apps",
  recentActions: "platform_recent_actions",
  search: "platform_search",
  resolveRefs: "platform_resolve_refs",
  listLinks: "platform_list_links",
  createLink: "platform_create_link",
  deleteLink: "platform_delete_link",
  matchRef: "platform_match_ref",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;
const LINK_ID_MAX_CHARS = 64;

export interface PlatformToolDeps {
  readonly search: Pick<SearchUseCases, "searchWorkspace">;
  readonly references: Pick<
    ReferenceUseCases,
    "resolveRefs" | "listLinks" | "createLink" | "deleteLink" | "matchReference"
  >;
  readonly installations: Pick<InstallationUseCases, "listInstallations">;
  readonly activity: Pick<ActivityUseCases, "listActivity">;
  readonly limits: HostLimits;
}

export const resolvedItem = z.object({
  uri: z.string(),
  state: z.enum(VIEWER_STATES),
  title: z.string().nullable(),
  subtitle: z.string().nullable(),
});

export function toResolvedItem(resolved: ResolvedRef): z.input<typeof resolvedItem> {
  return {
    uri: resolved.uri,
    state: resolved.state,
    title: resolved.card?.title ?? null,
    subtitle: resolved.card?.subtitle ?? null,
  };
}

function whoami(): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.whoami,
      title: "Who am I",
      description:
        "Tells you who you act as in Khizana: the member, the workspace and your role in it, this " +
        "connection's scopes and the apps it reaches. Call it first in a new conversation, or " +
        "when a tool you expected is missing.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        userId: z.string(),
        workspaceId: z.string(),
        role: z.enum(WORKSPACE_ROLES),
        connection: z.object({
          id: z.string(),
          name: z.string(),
          scopes: z.array(z.enum(OPERATION_ACCESS)),
        }),
        miniApps: z.array(z.object({ app: z.string(), name: z.string() })),
      }),
    },
    async (ctx) => ({
      output: {
        userId: ctx.principal.userId,
        workspaceId: ctx.principal.workspaceId,
        role: ctx.role,
        connection: {
          id: ctx.principal.connectionId,
          name: ctx.principal.connectionName,
          scopes: [...ctx.principal.scopes],
        },
        miniApps: [...ctx.apps],
      },
      refs: [],
    }),
  );
}

function listMiniApps(deps: PlatformToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.listMiniApps,
      title: "List apps",
      description:
        "Lists the apps installed in this workspace with their state (installed, disabled, " +
        "uninstalled or waiting for consent) and whether they are shown to you. Use it when the " +
        "user asks which apps they have, or why an app's tools are missing.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        items: z.array(
          z.object({
            app: z.string(),
            name: z.string(),
            status: z.enum(EFFECTIVE_STATUSES),
            accessible: z.boolean(),
            shown: z.boolean(),
          }),
        ),
      }),
    },
    async (ctx) => {
      const views = await deps.installations.listInstallations(ctx.call);
      return { output: { items: [...views] }, refs: [] };
    },
  );
}

function recentActions(deps: PlatformToolDeps): McpTool {
  const { limits } = deps;
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.recentActions,
      title: "Recent activity",
      description:
        "Lists what happened in this workspace, newest first: who did what to which item, from " +
        `the web, an agent or another surface, at most ${limits.activityMaxPageSize} at a time. ` +
        "source names the surface; agent is what an MCP client reported itself as, not verified. " +
        "Use it when the user asks what changed recently or who did something; when hasMore " +
        "is true, pass nextCursor back as cursor for older entries.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          cursor: cursorParam.optional(),
          limit: z.number().int().min(1).max(limits.activityMaxPageSize).optional(),
        })
        .strict(),
      output: z.object({
        items: z.array(
          z.object({
            id: z.string(),
            at: z.string(),
            actor: z.object({ kind: z.enum(ACTOR_KINDS), id: z.string(), label: z.string() }),
            action: z.string(),
            app: z.string(),
            target: z.object({ kind: z.string(), id: z.string() }).nullable(),
            result: z.enum(AUDIT_RESULTS),
            source: z.enum(AUDIT_SOURCES),
            agent: agentIdentitySchema.nullable(),
          }),
        ),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
      }),
    },
    async (ctx, input) => {
      const page = await deps.activity.listActivity(ctx.call, input);
      const items = page.items.map((item) => ({ ...item, at: item.at.toISOString() }));
      return { output: { ...page, items }, refs: [] };
    },
  );
}

function search(deps: PlatformToolDeps): McpTool {
  const { limits } = deps;
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.search,
      title: "Search the workspace",
      description:
        `Searches what is saved in this workspace, across every app you can open, and returns ` +
        `the best ${limits.searchMaxHits} matches at most, each with a snippet and a reference ` +
        "URI. Start here when the user asks to find something; open a hit with " +
        `${PLATFORM_TOOL_NAMES.resolveRefs} or the owning app's tools.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          query: z.string().min(1).max(limits.searchQueryChars).describe("Words to look for."),
          apps: filterList.optional().describe("Only these app ids."),
          kinds: filterList.optional().describe("Only these resource kinds."),
          tags: filterList.optional().describe("Only items with these tags."),
          updatedAfter: instant.optional().describe("Only items changed after this time."),
          updatedBefore: instant.optional().describe("Only items changed before this time."),
          limit: z.number().int().min(1).max(limits.searchMaxHits).optional(),
        })
        .strict(),
      output: z.object({
        hits: z.array(
          z.object({
            uri: z.string(),
            title: z.string(),
            snippet: z.string(),
            updatedAt: z.string(),
          }),
        ),
      }),
    },
    async (ctx, input) => {
      const hits = await deps.search.searchWorkspace(ctx.call, {
        text: input.query,
        apps: input.apps,
        kinds: input.kinds,
        tags: input.tags,
        updatedAfter: input.updatedAfter,
        updatedBefore: input.updatedBefore,
        limit: input.limit,
      });
      const items = hits.map((hit) => ({
        uri: hit.uri,
        title: hit.card.title,
        snippet: hit.snippet,
        updatedAt: hit.updatedAt,
      }));
      return { output: { hits: items }, refs: hits.map((hit) => hit.ref) };
    },
  );
}

function resolveRefs(deps: PlatformToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.resolveRefs,
      title: "Resolve references",
      description:
        "Turns reference URIs (khizana:<app>/<kind>/<id>) into what they point at: a title and " +
        "whether you can open it. Use it to show a reference found in search, a link or a note; " +
        "one you may not open comes back unavailable, never with its content.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({ refs: z.array(refParam).min(1).max(deps.limits.refsPerResolveBatch) })
        .strict(),
      output: z.object({ items: z.array(resolvedItem) }),
    },
    async (ctx, input) => {
      const resolved = await deps.references.resolveRefs(ctx.call, { refs: input.refs });
      return { output: { items: resolved.map(toResolvedItem) }, refs: input.refs };
    },
  );
}

function listLinks(deps: PlatformToolDeps): McpTool {
  const { limits } = deps;
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.listLinks,
      title: "List links",
      description:
        "Lists the links from one item (direction outgoing) or to it (incoming, its backlinks), " +
        `one page of at most ${limits.linksMaxPageSize} at a time. Use it to see what an item ` +
        "relates to; when hasMore is true, pass nextCursor back as cursor for the next page.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          anchor: refParam.describe("The item whose links to list: khizana:<app>/<kind>/<id>."),
          direction: z.enum(LINK_DIRECTIONS),
          kinds: z.array(linkKindParam).max(FILTER_MAX_VALUES).optional(),
          cursor: cursorParam.optional(),
          limit: z.number().int().min(1).max(limits.linksMaxPageSize).optional(),
        })
        .strict(),
      output: z.object({
        items: z.array(
          z.object({
            linkId: z.string(),
            kind: z.string(),
            origin: z.string(),
            far: resolvedItem,
          }),
        ),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
      }),
    },
    async (ctx, input) => {
      const page = await deps.references.listLinks(ctx.call, input);
      const items = page.items.map((entry) => ({
        linkId: entry.link.id,
        kind: entry.link.kind,
        origin: entry.link.origin,
        far: toResolvedItem(entry.far),
      }));
      const output = { items, hasMore: page.hasMore, nextCursor: page.nextCursor };
      return { output, refs: [input.anchor, ...page.items.map((entry) => entry.far.ref)] };
    },
  );
}

function createLink(deps: PlatformToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.createLink,
      title: "Link two items",
      description:
        "Relates two items with a link of one kind, such as related, blocks, parent or " +
        "duplicates. Use it when the user asks to connect two things; asking for a link that " +
        "already exists returns it unchanged with created false.",
      access: WRITE,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          from: refParam.describe("The item the link starts at: khizana:<app>/<kind>/<id>."),
          to: refParam.describe("The item the link points to: khizana:<app>/<kind>/<id>."),
          kind: linkKindParam,
        })
        .strict(),
      output: z.object({
        linkId: z.string(),
        kind: z.string(),
        from: z.string(),
        to: z.string(),
        created: z.boolean(),
      }),
    },
    async (ctx, input) => {
      const { link, created } = await deps.references.createLink(ctx.call, input);
      const output = {
        linkId: link.id,
        kind: link.kind,
        from: formatRef(link.from),
        to: formatRef(link.to),
        created,
      };
      return { output, refs: [link.from, link.to] };
    },
  );
}

function deleteLink(deps: PlatformToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.deleteLink,
      title: "Remove a link",
      description:
        `Removes one link made by hand, by the linkId ${PLATFORM_TOOL_NAMES.listLinks} returns. ` +
        "Use it when the user asks to disconnect two items; a link that follows an item's " +
        "content, such as a mention, goes away when that content is edited instead. Needs " +
        "confirm: true.",
      access: WRITE,
      destructive: true,
      idempotent: true,
      input: z
        .object({
          linkId: z.string().min(1).max(LINK_ID_MAX_CHARS).describe("The link's id."),
          confirm: confirmParam,
        })
        .strict(),
      output: z.object({ linkId: z.string(), deleted: z.boolean() }),
    },
    async (ctx, input) => {
      await deps.references.deleteLink(ctx.call, { linkId: input.linkId });
      return { output: { linkId: input.linkId, deleted: true }, refs: [] };
    },
  );
}

function matchRef(deps: PlatformToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PLATFORM_TOOL_NAMES.matchRef,
      title: "Find the reference for a link",
      description:
        "Turns what the user pasted, such as a Khizana web address or a reference URI, into the " +
        "reference URI of the item it points at, or null when it points at nothing you can " +
        `open. Use it before ${PLATFORM_TOOL_NAMES.resolveRefs} or ` +
        `${PLATFORM_TOOL_NAMES.createLink} when the user gives you an address instead of a URI.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          text: z
            .string()
            .min(1)
            .max(deps.limits.matchInputChars)
            .describe("The pasted address or reference."),
        })
        .strict(),
      output: z.object({ uri: z.string().nullable() }),
    },
    async (ctx, input) => {
      const ref = await deps.references.matchReference(ctx.call, { input: input.text });
      if (ref === null) return { output: { uri: null }, refs: [] };
      return { output: { uri: formatRef(ref) }, refs: [ref] };
    },
  );
}

/** Always listed, filtered only by scope and role: the host's own capabilities. */
export function createPlatformTools(deps: PlatformToolDeps): readonly McpTool[] {
  return [
    whoami(),
    listMiniApps(deps),
    recentActions(deps),
    search(deps),
    resolveRefs(deps),
    listLinks(deps),
    createLink(deps),
    deleteLink(deps),
    matchRef(deps),
  ];
}
