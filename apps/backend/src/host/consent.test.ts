import { describe, expect, test } from "bun:test";
import {
  bindOperation,
  defineOperationSpec,
  type HostPermission,
  type MiniAppSearchWriter,
  type Operation,
} from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { z } from "zod";
import {
  type AppFactory,
  install,
  issuePaths,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const v1 = createFixtureMiniApp();
const v2 = createFixtureMiniApp({
  version: "1.1.0",
  required: ["references.read", "references.write"],
  optional: ["search.write"],
});

const PING = (ws: string) => workspacePath(ws, `/apps/${APP}/ping`);
const INDEX = (ws: string) => workspacePath(ws, `/apps/${APP}/probes/granted-1/index`);
const INSTALLATION = (ws: string, rest = "") => workspacePath(ws, `/installations/${APP}${rest}`);

describe("consent", () => {
  test("a new required permission blocks the app until the owner approves it", async () => {
    await withHost({ apps: [v1] }, async (h) => {
      await install(h, h.ws.a, APP);
      h.rebuild([v2]);

      const listed = await h.call("GET", workspacePath(h.ws.a, "/installations"), {
        as: h.users.owner,
      });
      expect(listed.body).toMatchObject({
        data: [
          {
            app: APP,
            status: "needs_consent",
            missingPermissions: ["references.write"],
            installedVersion: "1.0.0",
            availableVersion: "1.1.0",
            accessible: false,
          },
        ],
      });
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(404);
      const surfaces = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.owner));
      expect(surfaces).toEqual([]);

      const granted = await h.call("POST", INSTALLATION(h.ws.a, "/grant"), {
        as: h.users.owner,
        body: { permissions: ["references.write"] },
      });
      expect(granted).toMatchObject({
        status: 200,
        body: { status: "installed", missingPermissions: [] },
      });
      expect(h.audit.events.at(-1)).toMatchObject({
        action: "miniapp.permissions_granted",
        summary: {
          before: { grantedPermissions: ["references.read"], grantedForVersion: "1.0.0" },
          after: {
            grantedPermissions: ["references.read", "references.write"],
            grantedForVersion: "1.1.0",
          },
        },
      });
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(200);
    });
  });

  test("only the owner approves consent", async () => {
    await withHost({ apps: [v1] }, async (h) => {
      await install(h, h.ws.a, APP);
      h.rebuild([v2]);
      const response = await h.call("POST", INSTALLATION(h.ws.a, "/grant"), {
        as: h.users.editor,
        body: { permissions: ["references.write"] },
      });
      expect(response.status).toBe(403);
    });
  });
});

describe("grants are checked on every call", () => {
  test("revoking an optional permission takes its port away on the next call", async () => {
    await withHost({ apps: [v1] }, async (h) => {
      await install(h, h.ws.a, APP, { grant: ["references.read", "search.write"] });
      const index = () =>
        h.call("POST", INDEX(h.ws.a), { as: h.users.editor, body: { title: "Lanterns" } });
      expect((await index()).body).toEqual({ indexed: true, probeId: "granted-1" });

      const revoked = await h.call("POST", INSTALLATION(h.ws.a, "/revoke"), {
        as: h.users.owner,
        body: { permissions: ["search.write"] },
      });
      expect(revoked).toMatchObject({
        status: 200,
        body: { grantedPermissions: ["references.read"] },
      });
      expect(h.audit.events.at(-1)?.action).toBe("miniapp.permissions_revoked");
      expect((await index()).body).toEqual({ indexed: false, probeId: "granted-1" });
    });
  });

  test("a required permission cannot be revoked", async () => {
    await withHost({ apps: [v1] }, async (h) => {
      await install(h, h.ws.a, APP);
      const response = await h.call("POST", INSTALLATION(h.ws.a, "/revoke"), {
        as: h.users.owner,
        body: { permissions: ["references.read"] },
      });
      expect(response.status).toBe(422);
      expect(issuePaths(response)).toEqual(["permissions"]);
    });
  });

  test("a port kept from an earlier request refuses to act", async () => {
    let kept: MiniAppSearchWriter | undefined;
    const stash = defineOperationSpec({
      id: "stash_port",
      title: "Stash",
      description: "Keeps the search port past its request.",
      access: "write",
      destructive: false,
      input: z.object({}),
      output: z.object({ stashed: z.boolean() }),
      http: { method: "POST", path: "/stash" },
    });
    const reuse = defineOperationSpec({
      id: "reuse_port",
      title: "Reuse",
      description: "Calls the port kept by stash_port.",
      access: "write",
      destructive: false,
      input: z.object({}),
      output: z.object({ reused: z.boolean() }),
      http: { method: "POST", path: "/reuse" },
    });
    const operations: Operation<never, HostPermission>[] = [
      bindOperation(stash, {
        async handle(ctx) {
          kept = ctx.ports["search.write"];
          return { stashed: kept !== undefined };
        },
      }),
      bindOperation(reuse, {
        async handle() {
          await kept?.upsert({
            kind: PROBE_KIND,
            id: "granted-1",
            title: "Kept",
            body: "",
            tags: [],
            language: "simple",
            updatedAt: new Date(),
          });
          return { reused: true };
        },
      }),
    ];
    const leaky: AppFactory = (infra) => ({
      ...createFixtureMiniApp({ id: "leaky", pingCommand: "leak" })(infra),
      operations,
    });

    await withHost({ apps: [leaky] }, async (h) => {
      await install(h, h.ws.a, "leaky", { grant: ["references.read", "search.write"] });
      const path = (op: string) => workspacePath(h.ws.a, `/apps/leaky/${op}`);
      const stashed = await h.call("POST", path("stash"), { as: h.users.editor });
      expect(stashed.body).toEqual({ stashed: true });

      const reused = await h.call("POST", path("reuse"), { as: h.users.editor });
      expect(reused).toMatchObject({
        status: 403,
        body: { code: "miniapp.permission_not_granted", detail: { permission: "search.write" } },
      });
    });
  });
});
