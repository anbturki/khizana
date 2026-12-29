import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { HostPermission, ReferenceResolver } from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { formatRef } from "@khizana/shared/host";
import { z } from "zod";
import {
  type AppFactory,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const GRANT: readonly HostPermission[] = ["references.read", "references.write", "search.write"];
const probeUri = (id: string) => formatRef({ app: APP, kind: PROBE_KIND, id });

interface ResolverCall {
  readonly workspaceId: string;
  readonly actorId: string;
}

/** The fixture, with its resolver recording which workspace every call was made for. */
function spiedFixture(calls: ResolverCall[]): AppFactory {
  return (infra) => {
    const app = createFixtureMiniApp()(infra);
    const inner = app.resolver;
    if (inner === null) throw new Error("the fixture declares a resolver");
    const resolver: ReferenceResolver = {
      async resolve(ctx, refs) {
        calls.push({ workspaceId: ctx.workspaceId, actorId: ctx.actor.id });
        return inner.resolve(ctx, refs);
      },
      match: inner.match,
    };
    return { ...app, resolver };
  };
}

const linkId = z.object({ id: z.string() });

/** Workspace A with an installation, a mention, a manual link and a search document. */
async function seedWorkspaceA(h: HostHarness): Promise<string> {
  await install(h, h.ws.a, APP, { grant: GRANT });
  await install(h, h.ws.b, APP, { grant: GRANT });
  const as = h.users.editor;
  const mentioned = await h.call(
    "POST",
    workspacePath(h.ws.a, `/apps/${APP}/probes/granted-1/mentions`),
    {
      as,
      body: { targets: [probeUri("granted-2")] },
    },
  );
  expect(mentioned.body).toEqual({ added: 1, removed: 0 });
  const indexed = await h.call(
    "POST",
    workspacePath(h.ws.a, `/apps/${APP}/probes/granted-1/index`),
    {
      as,
      body: { title: "Lanterns", body: "paper lanterns" },
    },
  );
  expect(indexed.body).toEqual({ indexed: true, probeId: "granted-1" });
  const created = await h.call("POST", workspacePath(h.ws.a, "/links"), {
    as,
    body: { from: probeUri("granted-1"), to: probeUri("granted-3"), kind: "related" },
  });
  return linkId.parse(created.body).id;
}

function httpAttempts(h: HostHarness, link: string) {
  const a = (rest: string) => workspacePath(h.ws.a, rest);
  const install = {
    audience: "all_members",
    activationPolicy: "opt_in",
    grant: ["references.read"],
  };
  const anchor = new URLSearchParams({ anchor: probeUri("granted-1"), direction: "outgoing" });
  // Reads first and the uninstall last, so every call still finds A's data in place.
  return [
    ["GET", a("/installations"), undefined],
    ["GET", a(`/apps/${APP}/ping`), undefined],
    ["GET", a(`/links?${anchor}`), undefined],
    ["POST", a("/refs/resolve"), { refs: [probeUri("granted-1")] }],
    ["POST", a("/refs/match"), { input: probeUri("granted-1") }],
    ["GET", a("/search?q=lanterns"), undefined],
    [
      "POST",
      a("/links"),
      { from: probeUri("granted-1"), to: probeUri("granted-4"), kind: "blocks" },
    ],
    ["DELETE", a(`/links/${link}`), undefined],
    ["POST", a(`/apps/${APP}/probes/granted-1/index`), { title: "x" }],
    ["POST", a(`/apps/${APP}/probes/granted-1/mentions`), { targets: [] }],
    ["DELETE", a(`/apps/${APP}/probes/granted-2`), { confirm: true }],
    ["PUT", a(`/installations/${APP}/choice`), { choice: "hidden" }],
    ["PATCH", a(`/installations/${APP}`), { audience: "owners_only" }],
    ["POST", a(`/installations/${APP}/grant`), { permissions: ["search.write"] }],
    ["POST", a(`/installations/${APP}/revoke`), { permissions: ["search.write"] }],
    ["POST", a(`/installations/${APP}/enable`), undefined],
    ["PUT", a(`/installations/${APP}`), install],
    ["POST", a(`/installations/${APP}/disable`), undefined],
    ["DELETE", a(`/installations/${APP}`), undefined],
  ] as const;
}

describe("negative tenancy: a member of workspace B only, against workspace A", () => {
  test("every HTTP route answers 404 and writes no audit row", async () => {
    await withHost({ apps: [createFixtureMiniApp()] }, async (h) => {
      const link = await seedWorkspaceA(h);
      const before = h.audit.events.length;
      for (const [method, path, body] of httpAttempts(h, link)) {
        const response = await h.call(method, path, { as: h.users.outsider, body });
        expect({ method, path, status: response.status }).toEqual({ method, path, status: 404 });
      }
      expect(h.audit.events.slice(before)).toEqual([]);
    });
  });

  test("every use case refuses with NotFound", async () => {
    await withHost({ apps: [createFixtureMiniApp()] }, async (h) => {
      await seedWorkspaceA(h);
      const { installations, operations, references, search, appAccess } = h.host().useCases;
      const ctx = h.ctx(h.ws.a, h.users.outsider);
      const own = { kind: PROBE_KIND, id: "granted-1" };
      const attempts: readonly (() => Promise<unknown>)[] = [
        () => appAccess.forCaller(ctx),
        () => installations.listInstallations(ctx),
        () => installations.setMemberChoice(ctx, { app: APP, choice: "shown" }),
        () => operations.resolveSurfaces(ctx),
        () => operations.invokeOperation(ctx, { app: APP, operationId: "ping_host", input: {} }),
        () => references.syncMentions(ctx, APP, { from: own, entries: [] }),
        () => references.tombstoneTarget(ctx, APP, { target: own, state: "deleted" }),
        () => references.readReference(ctx, { uri: probeUri("granted-1") }),
        () => references.matchReference(ctx, { input: probeUri("granted-1") }),
        () =>
          search.writeDocument(ctx, APP, {
            ...own,
            title: "x",
            body: "",
            tags: [],
            language: "simple",
            updatedAt: new Date(),
          }),
        () => search.removeDocument(ctx, APP, own),
      ];
      for (const attempt of attempts) {
        await expect(attempt()).rejects.toBeInstanceOf(NotFoundError);
      }
    });
  });

  test("A's link id is not found through B, and A's link survives the attempt", async () => {
    await withHost({ apps: [createFixtureMiniApp()] }, async (h) => {
      const link = await seedWorkspaceA(h);
      const throughB = await h.call("DELETE", workspacePath(h.ws.b, `/links/${link}`), {
        as: h.users.outsider,
      });
      expect(throughB.status).toBe(404);
      const query = new URLSearchParams({ anchor: probeUri("granted-1"), direction: "outgoing" });
      const inA = await h.call("GET", workspacePath(h.ws.a, `/links?${query}`), {
        as: h.users.viewer,
      });
      expect(JSON.stringify(inA.body)).toContain(link);
    });
  });

  test("a resolver is only ever asked about the caller's own workspace", async () => {
    const calls: ResolverCall[] = [];
    await withHost({ apps: [spiedFixture(calls)] }, async (h) => {
      const link = await seedWorkspaceA(h);
      for (const [method, path, body] of httpAttempts(h, link)) {
        await h.call(method, path, { as: h.users.outsider, body });
      }
      const inB = new URLSearchParams({ anchor: probeUri("granted-1"), direction: "incoming" });
      await h.call("GET", workspacePath(h.ws.b, `/links?${inB}`), { as: h.users.outsider });

      const outsiderCalls = calls.filter((call) => call.actorId === h.users.outsider);
      expect(outsiderCalls.length).toBeGreaterThan(0);
      expect(outsiderCalls.every((call) => call.workspaceId === h.ws.b)).toBe(true);
    });
  });
});
