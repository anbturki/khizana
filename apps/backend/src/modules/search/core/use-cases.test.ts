import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import { formatRef, HOST_LIMITS, type ResourceRef } from "@khizana/shared/host";
import type { GuardedResolver } from "../../references/core/guarded-resolve";
import type { ResolverRegistry } from "../../references/core/resolver-registry-port";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryAppAccess } from "../../shared/testing/memory-app-access";
import type { SearchIndex, SearchQuery } from "./search-index-port";
import { createSearchUseCases } from "./use-cases";

const WS = "ws-1";
const ctx = buildCallContext({ workspaceId: WS });

function recordingIndex(ids: readonly string[]) {
  const queries: SearchQuery[] = [];
  const index: SearchIndex = {
    upsert: async () => {},
    remove: async () => {},
    removeAllFor: async () => 0,
    replaceSections: async () => {},
    querySections: async () => [],
    async query(q) {
      queries.push(q);
      return ids.map((id) => ({
        ref: { app: "fixture", kind: "probe", id },
        snippet: id,
        rank: 1,
        resourceUpdatedAt: new Date(0),
      }));
    },
  };
  return { index, queries };
}

const grantedOnly: GuardedResolver = {
  async cards(_ctx, refs) {
    const granted = refs.filter((ref: ResourceRef) => ref.id.startsWith("granted-"));
    return new Map(
      granted.map((ref) => [formatRef(ref), { title: `Live ${ref.id}`, href: "/x" as const }]),
    );
  },
  embed: async () => null,
  match: async () => null,
};

const registry: ResolverRegistry = {
  resolverFor: () => null,
  embedderFor: () => null,
  linkKind: () => null,
  resourceKind: () => null,
  capabilities: () => new Set(),
  iconKeys: () => new Set(),
  matchingApps: () => [],
  symmetricLinkKinds: () => [],
};

function useCases(ids: readonly string[], accessible: readonly string[] = ["fixture"]) {
  const { index, queries } = recordingIndex(ids);
  const appAccess = createMemoryAppAccess({
    [WS]: { role: "viewer", accessible: new Set(accessible), shown: new Set() },
  });
  const search = createSearchUseCases({
    appAccess,
    index,
    registry,
    guarded: grantedOnly,
    limits: HOST_LIMITS,
  });
  return { search, queries };
}

describe("searchWorkspace", () => {
  test("the limit is capped and candidates are overfetched for filtering", async () => {
    const { search, queries } = useCases([]);
    await search.searchWorkspace(ctx, { text: "lanterns", limit: 500 });
    expect(queries[0]?.limit).toBe(HOST_LIMITS.searchMaxHits * HOST_LIMITS.searchOverfetch);
  });

  test("hits the resolver does not grant are dropped and the rest cut to the limit", async () => {
    const { search } = useCases(["granted-1", "forbidden-2", "granted-3", "granted-4"]);
    const hits = await search.searchWorkspace(ctx, { text: "lanterns", limit: 2 });
    expect(hits.map((hit) => [hit.ref.id, hit.card.title])).toEqual([
      ["granted-1", "Live granted-1"],
      ["granted-3", "Live granted-3"],
    ]);
  });

  test("only apps the caller may open are searched", async () => {
    const { search, queries } = useCases([], ["fixture"]);
    await search.searchWorkspace(ctx, { text: "lanterns", apps: ["fixture", "secret"] });
    expect(queries[0]?.apps).toEqual(["fixture"]);
  });

  test("blank text or no accessible app does not touch the index", async () => {
    const blank = useCases(["granted-1"]);
    expect(await blank.search.searchWorkspace(ctx, { text: "   " })).toEqual([]);
    const none = useCases(["granted-1"], []);
    expect(await none.search.searchWorkspace(ctx, { text: "lanterns" })).toEqual([]);
    expect([...blank.queries, ...none.queries]).toEqual([]);
  });

  test("another workspace is not found", async () => {
    const { search } = useCases([]);
    const attempt = search.searchWorkspace(buildCallContext({ workspaceId: "ws-2" }), {
      text: "lanterns",
    });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });
});
