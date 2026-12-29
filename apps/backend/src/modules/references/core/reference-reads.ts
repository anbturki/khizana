import { NotFoundError } from "@anbase/errors";
import type { LinkEntry, LinkPage, ReferenceCard, ResolvedRef } from "@khizana/host-sdk";
import { formatRef, type LinkDirection, parseRef, type ResourceRef } from "@khizana/shared/host";
import type { AppAccess } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { Link, LinkQuery } from "./link-repository";
import {
  incomingEntry,
  invalid,
  type LinkListQuery,
  outgoingEntry,
  type ReferenceContent,
  type ReferenceUseCaseDeps,
  requireAccessible,
  requireGranted,
  resolveContext,
  resolvedFrom,
  unversioned,
} from "./reference-rules";

/** Reads of the link graph and of single references, filtered to what the caller may open. */
export function createReferenceReads(deps: ReferenceUseCaseDeps) {
  const { appAccess, guarded, links, limits } = deps;

  function linkQuery(query: LinkListQuery, anchor: ResourceRef, access: AppAccess): LinkQuery {
    const cursor = query.cursor === undefined ? null : deps.cursors.decode(query.cursor, String);
    const requested = query.limit ?? limits.linksPageSize;
    const limit = Math.min(Math.max(Math.trunc(requested), 1), limits.linksMaxPageSize);
    const base = { anchor, kinds: query.kinds, cursor, limit };
    switch (query.direction) {
      case "outgoing":
        return { ...base, direction: query.direction };
      case "incoming":
        return { ...base, direction: query.direction, accessibleApps: access.accessible };
    }
  }

  function farEnd(direction: LinkDirection, link: Link): ResourceRef {
    switch (direction) {
      case "outgoing":
        return link.to;
      case "incoming":
        return link.from;
    }
  }

  function toEntries(
    direction: LinkDirection,
    page: readonly Link[],
    cards: ReadonlyMap<string, ReferenceCard>,
  ): readonly LinkEntry[] {
    switch (direction) {
      case "outgoing":
        return page.map((link) => outgoingEntry(link, cards));
      case "incoming":
        return page
          .map((link) => incomingEntry(link, cards))
          .filter((entry): entry is LinkEntry => entry !== null);
    }
  }

  /** A page may hold fewer than `limit` entries after filtering; the cursor still advances. */
  async function listLinks(ctx: CallContext, query: LinkListQuery): Promise<LinkPage> {
    const access = await appAccess.forCaller(ctx);
    requireAccessible(access, query.anchor.app);
    const resolveCtx = resolveContext(ctx, access.role);
    const anchor = unversioned(query.anchor);
    await requireGranted(guarded, resolveCtx, [anchor], access);

    const page = await links.list(ctx.workspaceId, linkQuery(query, anchor, access));
    const farRefs = page.items.map((link) => farEnd(query.direction, link));
    const cards = await guarded.cards(resolveCtx, farRefs, access.accessible);
    return {
      items: toEntries(query.direction, page.items, cards),
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
    };
  }

  async function resolveRefs(
    ctx: CallContext,
    input: { readonly refs: readonly ResourceRef[] },
  ): Promise<readonly ResolvedRef[]> {
    if (input.refs.length > limits.refsPerResolveBatch) {
      throw invalid("refs", `At most ${limits.refsPerResolveBatch} references per call.`);
    }
    const access = await appAccess.forCaller(ctx);
    const cards = await guarded.cards(
      resolveContext(ctx, access.role),
      input.refs,
      access.accessible,
    );
    return input.refs.map((ref) => resolvedFrom(ref, cards));
  }

  async function matchReference(
    ctx: CallContext,
    input: { readonly input: string },
  ): Promise<ResourceRef | null> {
    const access = await appAccess.forCaller(ctx);
    const text = input.input.trim();
    const parsed = parseRef(text);
    if (parsed !== null) return access.accessible.has(parsed.app) ? parsed : null;
    return guarded.match(resolveContext(ctx, access.role), text, access.accessible);
  }

  /** Anything the viewer may not open is NotFound, so the caller never learns it exists. */
  async function readReference(
    ctx: CallContext,
    input: { readonly uri: string },
  ): Promise<ReferenceContent> {
    const access = await appAccess.forCaller(ctx);
    const ref = parseRef(input.uri);
    if (ref === null) throw new NotFoundError();
    requireAccessible(access, ref.app);
    const content = await guarded.embed(resolveContext(ctx, access.role), ref, access.accessible);
    if (content === null) throw new NotFoundError();
    return { ref, uri: formatRef(ref), ...content };
  }

  return { listLinks, resolveRefs, matchReference, readReference };
}
