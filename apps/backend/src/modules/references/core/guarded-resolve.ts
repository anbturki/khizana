import type { Logger } from "@anbase/logger";
import type {
  AppResolveContext,
  EmbedBlock,
  MiniAppRecordReader,
  ReferenceCard,
  ReferenceResolver,
  ResolveContext,
  ResolveResult,
} from "@khizana/host-sdk";
import {
  formatRef,
  type HostLimits,
  RESOLVE_ACCESS,
  type ResolverCapability,
  type ResourceRef,
} from "@khizana/shared/host";
import { createCardCheck } from "./card-check";
import type { ResolverRegistry } from "./resolver-registry-port";

export interface EmbedContent {
  readonly card: ReferenceCard;
  readonly blocks: readonly EmbedBlock[];
  readonly truncated: boolean;
}

/**
 * Every call into a mini-app's resolver goes through here: batched per app, time-boxed, and its
 * output checked. A slow or broken app makes its own refs unavailable; it never fails the caller.
 */
export interface GuardedResolver {
  /** Cards for the refs the viewer may open, keyed by `formatRef`; a missing key is unavailable. */
  cards(
    ctx: ResolveContext,
    refs: readonly ResourceRef[],
    accessibleApps: ReadonlySet<string>,
  ): Promise<ReadonlyMap<string, ReferenceCard>>;
  /** Blocks when the app embeds, else the card alone; null when the viewer may not open it. */
  embed(
    ctx: ResolveContext,
    ref: ResourceRef,
    accessibleApps: ReadonlySet<string>,
  ): Promise<EmbedContent | null>;
  /** The first accessible app that claims the pasted input. */
  match(
    ctx: ResolveContext,
    input: string,
    accessibleApps: ReadonlySet<string>,
  ): Promise<ResourceRef | null>;
}

export interface GuardedResolverDeps {
  readonly registry: ResolverRegistry;
  readonly limits: HostLimits;
  readonly logger: Logger;
  /** The app's own workspace records, read-only, for the caller's workspace. */
  readonly records: (ctx: ResolveContext, app: string) => MiniAppRecordReader;
}

const CAPABILITY = { match: "match", embed: "embed" } as const satisfies Record<
  string,
  ResolverCapability
>;

class ResolverTimeoutError extends Error {
  constructor(ms: number) {
    super(`resolver took longer than ${ms} ms`);
    this.name = "ResolverTimeoutError";
  }
}

async function withTimeout<T>(work: () => Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ResolverTimeoutError(ms)), ms);
  });
  try {
    return await Promise.race([work(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function groupByApp(refs: readonly ResourceRef[]): ReadonlyMap<string, readonly ResourceRef[]> {
  const byApp = new Map<string, Map<string, ResourceRef>>();
  for (const ref of refs) {
    const group = byApp.get(ref.app) ?? new Map<string, ResourceRef>();
    group.set(formatRef(ref), ref);
    byApp.set(ref.app, group);
  }
  return new Map([...byApp].map(([app, group]) => [app, [...group.values()]]));
}

function chunk<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

export function createGuardedResolver(deps: GuardedResolverDeps): GuardedResolver {
  const { registry, limits, logger } = deps;
  const check = createCardCheck(limits, (app) => registry.iconKeys(app));

  function forApp(ctx: ResolveContext, app: string): AppResolveContext {
    return { ...ctx, records: deps.records(ctx, app) };
  }

  function acceptedCards(
    ctx: ResolveContext,
    app: string,
    batch: readonly ResourceRef[],
    results: readonly ResolveResult[],
  ): readonly (readonly [string, ReferenceCard])[] {
    const asked = new Set(batch.map(formatRef));
    const accepted: (readonly [string, ReferenceCard])[] = [];
    let denied = 0;
    for (const result of results) {
      const key = formatRef(result.ref);
      if (!asked.has(key)) continue;
      if (result.access !== RESOLVE_ACCESS.granted) {
        denied += 1;
        continue;
      }
      const card = check.card(app, result.card);
      if (card === null) {
        logger.warn({ requestId: ctx.requestId, app }, "resolver returned a card the host rejects");
        continue;
      }
      accepted.push([key, card]);
    }
    if (denied) logger.debug({ requestId: ctx.requestId, app, denied }, "resolver denied refs");
    return accepted;
  }

  async function resolveBatch(
    ctx: ResolveContext,
    app: string,
    resolver: ReferenceResolver,
    batch: readonly ResourceRef[],
  ): Promise<readonly (readonly [string, ReferenceCard])[]> {
    try {
      const results = await withTimeout(
        () => resolver.resolve(forApp(ctx, app), batch),
        limits.resolverTimeoutMs,
      );
      return acceptedCards(ctx, app, batch, results);
    } catch (error) {
      logger.warn({ requestId: ctx.requestId, app, err: error }, "resolver failed");
      return [];
    }
  }

  async function cardsForApp(
    ctx: ResolveContext,
    app: string,
    refs: readonly ResourceRef[],
    accessibleApps: ReadonlySet<string>,
  ): Promise<readonly (readonly [string, ReferenceCard])[]> {
    const resolver = registry.resolverFor(app);
    if (!accessibleApps.has(app) || resolver === null) return [];
    const batches = chunk(refs, limits.refsPerResolveBatch);
    const resolved = await Promise.all(
      batches.map((batch) => resolveBatch(ctx, app, resolver, batch)),
    );
    return resolved.flat();
  }

  async function cards(
    ctx: ResolveContext,
    refs: readonly ResourceRef[],
    accessibleApps: ReadonlySet<string>,
  ): Promise<ReadonlyMap<string, ReferenceCard>> {
    const groups = [...groupByApp(refs)];
    const perApp = await Promise.all(
      groups.map(([app, group]) => cardsForApp(ctx, app, group, accessibleApps)),
    );
    return new Map(perApp.flat());
  }

  async function embedWithEmbedder(
    ctx: ResolveContext,
    ref: ResourceRef,
  ): Promise<EmbedContent | null> {
    const embedder = registry.embedderFor(ref.app);
    if (embedder === null) return null;
    try {
      const result = await withTimeout(
        () => embedder.embed(forApp(ctx, ref.app), ref, limits.embedMaxBlocks),
        limits.resolverTimeoutMs,
      );
      if (result.access !== RESOLVE_ACCESS.granted) return null;
      const card = check.card(ref.app, result.card);
      const blocks = check.blocks(result.blocks);
      if (card === null || blocks === null) {
        logger.warn({ requestId: ctx.requestId, app: ref.app }, "embedder output rejected");
        return null;
      }
      return { card, blocks, truncated: result.truncated };
    } catch (error) {
      logger.warn({ requestId: ctx.requestId, app: ref.app, err: error }, "embedder failed");
      return null;
    }
  }

  async function embed(
    ctx: ResolveContext,
    ref: ResourceRef,
    accessibleApps: ReadonlySet<string>,
  ): Promise<EmbedContent | null> {
    if (!accessibleApps.has(ref.app)) return null;
    if (registry.capabilities(ref.app).has(CAPABILITY.embed)) return embedWithEmbedder(ctx, ref);
    const card = (await cards(ctx, [ref], accessibleApps)).get(formatRef(ref));
    if (card === undefined) return null;
    return { card, blocks: [], truncated: false };
  }

  async function matchInApp(
    ctx: ResolveContext,
    app: string,
    input: string,
  ): Promise<ResourceRef | null> {
    const resolver = registry.resolverFor(app);
    if (resolver === null) return null;
    try {
      const ref = await withTimeout(
        async () => (await resolver.match?.(forApp(ctx, app), input)) ?? null,
        limits.resolverTimeoutMs,
      );
      return ref?.app === app ? ref : null;
    } catch (error) {
      logger.warn({ requestId: ctx.requestId, app, err: error }, "matcher failed");
      return null;
    }
  }

  async function match(
    ctx: ResolveContext,
    input: string,
    accessibleApps: ReadonlySet<string>,
  ): Promise<ResourceRef | null> {
    const candidates = registry
      .matchingApps(input)
      .filter((app) => accessibleApps.has(app))
      .filter((app) => registry.capabilities(app).has(CAPABILITY.match));
    for (const app of candidates) {
      const ref = await matchInApp(ctx, app, input);
      if (ref !== null) return ref;
    }
    return null;
  }

  return { cards, embed, match };
}
