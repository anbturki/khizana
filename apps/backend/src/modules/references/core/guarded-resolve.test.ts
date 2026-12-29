import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import type {
  MiniAppRecordReader,
  ReferenceCard,
  ReferenceEmbedder,
  ReferenceResolver,
  ResolveContext,
} from "@khizana/host-sdk";
import {
  formatRef,
  HOST_LIMITS,
  type ResolverCapability,
  type ResourceRef,
} from "@khizana/shared/host";
import { z } from "zod";
import { createGuardedResolver } from "./guarded-resolve";
import type { ResolverRegistry } from "./resolver-registry-port";

const logger = createLogger({ name: "guarded-test", level: "silent" });
const ctx: ResolveContext = {
  workspaceId: "ws-1",
  actor: { kind: "user", id: "user-1", userId: "user-1", label: "User" },
  role: "viewer",
  requestId: "req-1",
};
const GOOD_CARD: ReferenceCard = { title: "Item", iconKey: "item", href: "/apps/good/items/1" };
const ref = (app: string, id: string): ResourceRef => ({ app, kind: "item", id });
const NO_RECORDS: MiniAppRecordReader = {
  get: async () => null,
  list: async () => ({ records: [], next: null }),
};
/** What a misbehaving app could hand back despite its types. */
const untrustedCard = z.custom<ReferenceCard>(() => true);

function registryOf(
  resolvers: Record<string, ReferenceResolver>,
  embedders: Record<string, ReferenceEmbedder> = {},
  capabilities: Record<string, readonly ResolverCapability[]> = {},
): ResolverRegistry {
  return {
    resolverFor: (app) => resolvers[app] ?? null,
    embedderFor: (app) => embedders[app] ?? null,
    linkKind: () => null,
    resourceKind: () => null,
    capabilities: (app) => new Set(capabilities[app] ?? []),
    iconKeys: () => new Set(["item"]),
    matchingApps: () => Object.keys(resolvers),
    symmetricLinkKinds: () => [],
  };
}

function granting(card: unknown = GOOD_CARD, calls: ResourceRef[][] = []): ReferenceResolver {
  return {
    async resolve(_ctx, refs) {
      calls.push([...refs]);
      const returned = untrustedCard.parse(card);
      return refs.map((asked) => ({ ref: asked, access: "granted" as const, card: returned }));
    },
  };
}

const everyApp = new Set(["good", "bad", "slow", "broken", "other"]);

describe("guarded resolve", () => {
  test("keeps granted cards, keyed by reference", async () => {
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting() }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    const cards = await guarded.cards(ctx, [ref("good", "1")], everyApp);
    expect(cards.get(formatRef(ref("good", "1")))).toEqual(GOOD_CARD);
  });

  test("an app the caller cannot open is never asked", async () => {
    const calls: ResourceRef[][] = [];
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting(GOOD_CARD, calls) }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    const cards = await guarded.cards(ctx, [ref("good", "1")], new Set());
    expect(cards.size).toBe(0);
    expect(calls).toEqual([]);
  });

  test.each([
    ["an absolute href", { ...GOOD_CARD, href: "https://evil.example/x" }],
    ["a protocol-relative href", { ...GOOD_CARD, href: "//evil.example/x" }],
    ["a backslash href", { ...GOOD_CARD, href: "/\\evil.example" }],
    ["an undeclared icon", { ...GOOD_CARD, iconKey: "skull" }],
    ["a blank title", { ...GOOD_CARD, title: "  " }],
    ["a control character", { ...GOOD_CARD, title: "Item\u0007" }],
    ["an overlong title", { ...GOOD_CARD, title: "x".repeat(HOST_LIMITS.cardTitleChars + 1) }],
  ])("a card with %s is unavailable", async (_rule, card) => {
    const guarded = createGuardedResolver({
      registry: registryOf({ bad: granting(card) }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    const cards = await guarded.cards(ctx, [ref("bad", "1")], everyApp);
    expect(cards.size).toBe(0);
  });

  test("a slow or failing resolver degrades its own refs only", async () => {
    const slow: ReferenceResolver = {
      resolve: () => new Promise(() => {}),
    };
    const broken: ReferenceResolver = {
      resolve: async () => {
        throw new Error("boom");
      },
    };
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting(), slow, broken }),
      limits: { ...HOST_LIMITS, resolverTimeoutMs: 20 },
      logger,
      records: () => NO_RECORDS,
    });
    const refs = [ref("good", "1"), ref("slow", "1"), ref("broken", "1")];
    const cards = await guarded.cards(ctx, refs, everyApp);
    expect([...cards.keys()]).toEqual([formatRef(ref("good", "1"))]);
  });

  test("answers about refs nobody asked for are ignored", async () => {
    const liar: ReferenceResolver = {
      async resolve() {
        return [{ ref: ref("other", "9"), access: "granted", card: GOOD_CARD }];
      },
    };
    const guarded = createGuardedResolver({
      registry: registryOf({ good: liar }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    const cards = await guarded.cards(ctx, [ref("good", "1")], everyApp);
    expect(cards.size).toBe(0);
  });

  test("refs are batched per app and deduplicated", async () => {
    const calls: ResourceRef[][] = [];
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting(GOOD_CARD, calls) }),
      limits: { ...HOST_LIMITS, refsPerResolveBatch: 2 },
      logger,
      records: () => NO_RECORDS,
    });
    const refs = [ref("good", "1"), ref("good", "2"), ref("good", "1"), ref("good", "3")];
    await guarded.cards(ctx, refs, everyApp);
    expect(calls.map((batch) => batch.length)).toEqual([2, 1]);
  });

  test("embed checks the blocks as well as the card", async () => {
    const embedder: ReferenceEmbedder = {
      async embed() {
        return {
          access: "granted",
          card: GOOD_CARD,
          blocks: [
            { type: "paragraph", text: "fine\nline" },
            { type: "paragraph", text: "\u0000" },
          ],
          truncated: false,
        };
      },
    };
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting() }, { good: embedder }, { good: ["embed"] }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    expect(await guarded.embed(ctx, ref("good", "1"), everyApp)).toBeNull();
  });

  test("an app without embed falls back to its card", async () => {
    const guarded = createGuardedResolver({
      registry: registryOf({ good: granting() }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    expect(await guarded.embed(ctx, ref("good", "1"), everyApp)).toEqual({
      card: GOOD_CARD,
      blocks: [],
      truncated: false,
    });
  });

  test("a matcher may not claim a ref for another app", async () => {
    const claimsOther: ReferenceResolver = {
      resolve: async () => [],
      match: async () => ref("other", "1"),
    };
    const guarded = createGuardedResolver({
      registry: registryOf({ good: claimsOther }, {}, { good: ["match"] }),
      limits: HOST_LIMITS,
      logger,
      records: () => NO_RECORDS,
    });
    expect(await guarded.match(ctx, "/anything", everyApp)).toBeNull();
  });
});
