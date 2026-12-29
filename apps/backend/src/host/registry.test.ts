import { describe, expect, test } from "bun:test";
import { database } from "@khizana/db";
import { miniAppInstallation } from "@khizana/db/host";
import { createFixtureMiniApp, FIXTURE_DEFAULTS, fixtureMiniApp } from "@khizana/mini-app-fixture";
import { DEFAULT_MINI_APP_ACCENT } from "@khizana/shared/host";
import { and, eq } from "drizzle-orm";
import type { AppSurface } from "../modules/mini-apps/core/views";
import {
  type AppFactory,
  errorShape,
  install,
  issuePaths,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const apps = [fixtureMiniApp];
const PING = (ws: string) => workspacePath(ws, `/apps/${APP}/ping`);
const INDEX = (ws: string) => workspacePath(ws, `/apps/${APP}/probes/granted-1/index`);
const INSTALLATION = (ws: string, rest = "") => workspacePath(ws, `/installations/${APP}${rest}`);

function toolNames(surfaces: readonly AppSurface[]): readonly string[] {
  return surfaces.flatMap((surface) => surface.operations.map((operation) => operation.toolName));
}

function commands(surfaces: readonly AppSurface[]): readonly string[] {
  return surfaces.flatMap((surface) =>
    surface.operations.flatMap((operation) => operation.spec.telegram?.command ?? []),
  );
}

describe("registry done-when (2.4)", () => {
  test("an unauthenticated caller is 401 on every host route", async () => {
    await withHost({ apps }, async (h) => {
      const paths = ["/api/apps", workspacePath(h.ws.a, "/installations"), PING(h.ws.a)];
      for (const path of paths) expect((await h.call("GET", path)).status).toBe(401);
    });
  });

  test("an app that is not installed has no route and no surface", async () => {
    await withHost({ apps }, async (h) => {
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(404);
      const surfaces = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.owner));
      expect(surfaces).toEqual([]);
    });
  });

  test("activated gives 200 and the tool list; disabled gives 404 and no surfaces", async () => {
    await withHost({ apps }, async (h) => {
      const { operations } = h.host().useCases;
      const ownerCtx = h.ctx(h.ws.a, h.users.owner);
      expect((await install(h, h.ws.a, APP)).status).toBe(201);

      const ping = await h.call("GET", PING(h.ws.a), { as: h.users.owner });
      expect(ping).toMatchObject({ status: 200, body: { pong: true, greeting: "hi" } });
      const surfaces = await operations.resolveSurfaces(ownerCtx);
      expect(toolNames(surfaces)).toEqual([
        "fixture_ping_host",
        "fixture_index_probe",
        "fixture_mention_probes",
        "fixture_forget_probe",
        "fixture_save_probe_file",
        "fixture_read_probe_file",
        "fixture_notify_probe",
        "fixture_schedule_probe",
        "fixture_publish_probe",
      ]);
      expect(commands(surfaces)).toEqual(["ping"]);

      const disabled = await h.call("POST", INSTALLATION(h.ws.a, "/disable"), {
        as: h.users.owner,
      });
      expect(disabled).toMatchObject({ status: 200, body: { status: "disabled" } });
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(404);
      expect(await operations.resolveSurfaces(ownerCtx)).toEqual([]);

      const enabled = await h.call("POST", INSTALLATION(h.ws.a, "/enable"), { as: h.users.owner });
      expect(enabled.status).toBe(200);
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(200);
    });
  });

  test("a disabled app answers exactly like an app that does not exist", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP);
      await h.call("POST", INSTALLATION(h.ws.a, "/disable"), { as: h.users.owner });
      const disabled = await h.call("GET", PING(h.ws.a), { as: h.users.owner });
      const unknown = await h.call("GET", workspacePath(h.ws.a, "/apps/nothing/ping"), {
        as: h.users.owner,
      });
      expect(errorShape(disabled)).toEqual(errorShape(unknown));
    });
  });

  test("opt_in without the member's opt-in: reachable over HTTP, absent from surfaces", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { activationPolicy: "opt_in" });
      const editorCtx = h.ctx(h.ws.a, h.users.editor);
      const { operations } = h.host().useCases;

      expect((await h.call("GET", PING(h.ws.a), { as: h.users.editor })).status).toBe(200);
      expect(await operations.resolveSurfaces(editorCtx)).toEqual([]);

      const shown = await h.call("PUT", INSTALLATION(h.ws.a, "/choice"), {
        as: h.users.editor,
        body: { choice: "shown" },
      });
      expect(shown).toMatchObject({ status: 200, body: { shown: true, memberChoice: "shown" } });
      expect(toolNames(await operations.resolveSurfaces(editorCtx))).toContain("fixture_ping_host");
    });
  });

  test("a viewer sees read tools only and cannot run a write operation", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: ["references.read", "search.write"] });
      const surfaces = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.viewer));
      expect(toolNames(surfaces)).toEqual(["fixture_ping_host", "fixture_read_probe_file"]);

      const write = await h.call("POST", INDEX(h.ws.a), { as: h.users.viewer, body: {} });
      expect(write).toMatchObject({ status: 403, body: { code: "forbidden" } });
      const read = await h.call("GET", PING(h.ws.a), { as: h.users.viewer });
      expect(read.status).toBe(200);
    });
  });
});

describe("request validation", () => {
  const badInstall = { audience: "everyone", activationPolicy: "opt_in", grant: "all" };
  const badIndex = { title: 42 };

  test("an unauthenticated caller with an invalid body is 401, never 422", async () => {
    await withHost({ apps }, async (h) => {
      const install = await h.call("PUT", INSTALLATION(h.ws.a), { body: badInstall });
      const operation = await h.call("POST", INDEX(h.ws.a), { body: badIndex });
      expect([install.status, operation.status]).toEqual([401, 401]);
    });
  });

  test("a signed-in caller with an invalid body gets 422 with the failing fields", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: ["references.read", "search.write"] });
      const installAgain = await h.call("PUT", INSTALLATION(h.ws.a), {
        as: h.users.owner,
        body: badInstall,
      });
      expect(installAgain.status).toBe(422);
      expect(issuePaths(installAgain)).toEqual(["audience", "grant"]);

      const operation = await h.call("POST", INDEX(h.ws.a), { as: h.users.editor, body: badIndex });
      expect(operation).toMatchObject({ status: 422, body: { code: "unprocessable" } });
      expect(issuePaths(operation)).toEqual(["title"]);
    });
  });

  test("a path parameter is checked by the operation's own schema", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: ["references.read", "search.write"] });
      const tooLong = workspacePath(h.ws.a, `/apps/${APP}/probes/${"x".repeat(129)}/index`);
      const response = await h.call("POST", tooLong, { as: h.users.editor, body: {} });
      expect(response.status).toBe(422);
      expect(issuePaths(response)).toEqual(["probeId"]);
    });
  });
});

describe("installation lifecycle", () => {
  test("install writes one audit row carrying the request's source and id", async () => {
    await withHost({ apps }, async (h) => {
      const response = await install(h, h.ws.a, APP);
      expect(response.body).toMatchObject({
        app: APP,
        status: "installed",
        grantedPermissions: ["references.read"],
        missingPermissions: [],
      });
      expect(h.audit.events).toHaveLength(1);
      expect(h.audit.events[0]).toMatchObject({
        workspaceId: h.ws.a,
        action: "miniapp.installed",
        app: "platform",
        target: { kind: "mini_app_installation", id: APP },
        result: "success",
        source: "web",
        requestId: response.requestId,
        actor: { id: h.users.owner },
      });
    });
  });

  test("members below owner cannot install; the refusal is audited", async () => {
    await withHost({ apps }, async (h) => {
      for (const as of [h.users.viewer, h.users.editor]) {
        const response = await h.call("PUT", INSTALLATION(h.ws.a), {
          as,
          body: { audience: "all_members", activationPolicy: "opt_in", grant: ["references.read"] },
        });
        expect(response).toMatchObject({ status: 403, body: { code: "forbidden" } });
      }
      const failures = h.audit.events.filter((event) => event.result === "failure");
      expect(failures.map((event) => [event.actor.id, event.reason])).toEqual([
        [h.users.viewer, "forbidden"],
        [h.users.editor, "forbidden"],
      ]);
    });
  });

  test.each([
    ["settings of the wrong shape", { settings: { greeting: 5 } }, "settings.greeting"],
    ["a grant missing a required permission", { grant: [] }, "grant"],
    [
      "a grant naming an unknown permission",
      { grant: ["references.read", "ghost.write"] },
      "grant.1",
    ],
    ["an unknown audience", { audience: "everyone" }, "audience"],
  ])("rejects %s with 422", async (_rule, body, path) => {
    await withHost({ apps }, async (h) => {
      const response = await install(h, h.ws.a, APP, body);
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({ code: "unprocessable" });
      expect(issuePaths(response)).toContain(path);
    });
  });

  test("a grant naming a permission the app does not ask for is 422", async () => {
    const narrow = createFixtureMiniApp({ id: "narrow", optional: [], pingCommand: "ping_narrow" });
    await withHost({ apps: [narrow] }, async (h) => {
      const response = await install(h, h.ws.a, "narrow", {
        grant: ["references.read", "search.write"],
      });
      expect(response.status).toBe(422);
      expect(issuePaths(response)).toEqual(["grant"]);
    });
  });

  test("installing twice is 409 with one failure row; reinstall reuses the row", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP);
      expect((await install(h, h.ws.a, APP)).status).toBe(409);
      expect(h.audit.events.map((event) => [event.action, event.result])).toEqual([
        ["miniapp.installed", "success"],
        ["miniapp.installed", "failure"],
      ]);

      const removed = await h.call("DELETE", INSTALLATION(h.ws.a), { as: h.users.owner });
      expect(removed).toMatchObject({ status: 204, body: null });
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(404);
      expect((await install(h, h.ws.a, APP)).status).toBe(201);

      const rows = await h.db
        .select({ id: miniAppInstallation.id })
        .from(miniAppInstallation)
        .where(and(eq(miniAppInstallation.workspaceId, h.ws.a), eq(miniAppInstallation.app, APP)));
      expect(rows).toHaveLength(1);
    });
  });

  test("a no-op writes no audit row", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP);
      const enabled = await h.call("POST", INSTALLATION(h.ws.a, "/enable"), { as: h.users.owner });
      const configured = await h.call("PATCH", INSTALLATION(h.ws.a), {
        as: h.users.owner,
        body: { audience: "all_members" },
      });
      expect([enabled.status, configured.status]).toEqual([200, 200]);
      expect(h.audit.events.map((event) => event.action)).toEqual(["miniapp.installed"]);
    });
  });

  test("configure records the fields it changed, before and after", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP);
      const response = await h.call("PATCH", INSTALLATION(h.ws.a), {
        as: h.users.owner,
        body: { settings: { greeting: "hey" }, audience: "all_members" },
      });
      expect(response.body).toMatchObject({ settings: { greeting: "hey" } });
      expect(h.audit.events.at(-1)).toMatchObject({
        action: "miniapp.configured",
        summary: {
          before: { settings: { greeting: "hi" } },
          after: { settings: { greeting: "hey" } },
        },
      });
      const ping = await h.call("GET", PING(h.ws.a), { as: h.users.viewer });
      expect(ping.body).toMatchObject({ greeting: "hey" });
    });
  });

  test("a non-owner lists only what they can open; the owner lists everything", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { audience: "owners_only" });
      const list = (as: string) => h.call("GET", workspacePath(h.ws.a, "/installations"), { as });
      expect(await list(h.users.owner)).toMatchObject({
        status: 200,
        body: { object: "list", data: [{ app: APP, accessible: true }], hasMore: false },
      });
      expect((await list(h.users.editor)).body).toMatchObject({ data: [] });
    });
  });

  test("only the owner reads an installation's settings", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { settings: { greeting: "hey" } });
      const list = (as: string) => h.call("GET", workspacePath(h.ws.a, "/installations"), { as });
      expect((await list(h.users.owner)).body).toMatchObject({
        data: [{ settings: { greeting: "hey" } }],
      });
      expect((await list(h.users.editor)).body).toMatchObject({ data: [{ settings: null }] });
    });
  });

  test("the catalog lists the apps this host runs", async () => {
    await withHost({ apps }, async (h) => {
      const response = await h.call("GET", "/api/apps", { as: h.users.outsider });
      expect(response).toMatchObject({
        status: 200,
        body: { data: [{ app: APP, permissions: { required: ["references.read"] } }] },
      });
    });
  });

  test("the catalog entry and the installation carry the app's accent", async () => {
    await withHost({ apps }, async (h) => {
      const accent = FIXTURE_DEFAULTS.accent;
      const catalog = await h.call("GET", "/api/apps", { as: h.users.outsider });
      expect(catalog.body).toMatchObject({ data: [{ app: APP, accent }] });

      expect((await install(h, h.ws.a, APP)).body).toMatchObject({ app: APP, accent });
      const listed = await h.call("GET", workspacePath(h.ws.a, "/installations"), {
        as: h.users.viewer,
      });
      expect(listed.body).toMatchObject({ data: [{ app: APP, accent }] });
    });
  });

  test("an app that names no accent shows the host default", async () => {
    const plain: AppFactory = (infra) => {
      const app = fixtureMiniApp(infra);
      return { ...app, manifest: { ...app.manifest, accent: undefined } };
    };
    await withHost({ apps: [plain] }, async (h) => {
      const accent = DEFAULT_MINI_APP_ACCENT;
      const catalog = await h.call("GET", "/api/apps", { as: h.users.outsider });
      expect(catalog.body).toMatchObject({ data: [{ app: APP, accent }] });

      await install(h, h.ws.a, APP);
      const listed = await h.call("GET", workspacePath(h.ws.a, "/installations"), {
        as: h.users.owner,
      });
      expect(listed.body).toMatchObject({ data: [{ app: APP, accent }] });
    });
  });

  test("the rows land in the database only for the rolled-back test transaction", async () => {
    let workspace = "";
    await withHost({ apps }, async (h) => {
      workspace = h.ws.a;
      await install(h, h.ws.a, APP);
    });
    const count = await database.db.$count(
      miniAppInstallation,
      eq(miniAppInstallation.workspaceId, workspace),
    );
    expect(count).toBe(0);
  });
});

describe("hide is not access control", () => {
  test("default_on and hidden: HTTP still 200, gone from surfaces", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { activationPolicy: "default_on" });
      const hidden = await h.call("PUT", INSTALLATION(h.ws.a, "/choice"), {
        as: h.users.editor,
        body: { choice: "hidden" },
      });
      expect(hidden).toMatchObject({ status: 200, body: { shown: false, accessible: true } });
      expect(h.audit.events.at(-1)).toMatchObject({ action: "miniapp.hidden", result: "success" });

      expect((await h.call("GET", PING(h.ws.a), { as: h.users.editor })).status).toBe(200);
      const editorSurfaces = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.editor));
      expect(editorSurfaces).toEqual([]);
      const ownerSurfaces = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.owner));
      expect(ownerSurfaces.map((surface) => surface.app)).toEqual([APP]);
    });
  });

  test("required blocks hiding (409) and keeps the stored choice for later", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { activationPolicy: "default_on" });
      const choose = (choice: string) =>
        h.call("PUT", INSTALLATION(h.ws.a, "/choice"), { as: h.users.editor, body: { choice } });
      const configure = (activationPolicy: string) =>
        h.call("PATCH", INSTALLATION(h.ws.a), { as: h.users.owner, body: { activationPolicy } });

      await choose("hidden");
      await configure("required");
      expect((await choose("hidden")).status).toBe(409);
      const underRequired = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.editor));
      expect(underRequired.map((surface) => surface.app)).toEqual([APP]);

      await configure("default_on");
      const afterSwitchBack = await h
        .host()
        .useCases.operations.resolveSurfaces(h.ctx(h.ws.a, h.users.editor));
      expect(afterSwitchBack).toEqual([]);
    });
  });

  test("owners_only keeps an editor out entirely: 404, not 403", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { audience: "owners_only" });
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.editor })).status).toBe(404);
      expect((await h.call("GET", PING(h.ws.a), { as: h.users.owner })).status).toBe(200);
      const choice = await h.call("PUT", INSTALLATION(h.ws.a, "/choice"), {
        as: h.users.editor,
        body: { choice: "shown" },
      });
      expect(choice.status).toBe(404);
    });
  });
});
