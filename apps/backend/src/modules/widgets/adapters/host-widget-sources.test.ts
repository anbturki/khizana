import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { bindOperation, defineOperationSpec } from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { z } from "zod";
import type { CallerApp } from "../../mini-apps/core/caller-apps";
import type { Installation } from "../../mini-apps/core/repositories";
import { PAGE_KIND_ADAPTERS } from "../../pages/adapters/page-kinds";
import { buildCallContext } from "../../shared/testing/call-context";
import { createHostWidgetSources } from "./host-widget-sources";

const WORKSPACE = "ws-sources";
const NOW = new Date("2026-11-09T09:00:00.000Z");

const touchSpec = defineOperationSpec({
  id: "touch_probe",
  title: "Touch",
  description: "Writes, though it takes no input.",
  access: "write",
  destructive: false,
  input: z.object({}),
  output: z.object({ touched: z.boolean() }),
  http: { method: "POST", path: "/touch" },
});

function callerApp(): CallerApp {
  const base = createFixtureMiniApp()({
    logger: createLogger({ name: "sources-test", level: "silent" }),
    clock: () => NOW,
  });
  const touch = bindOperation(touchSpec, { handle: async () => ({ touched: true }) });
  const widget = { title: "Probe", shape: "stat", sizes: ["s"] } as const;
  const miniApp = {
    ...base,
    manifest: {
      ...base.manifest,
      widgets: [
        { ...widget, key: "reads", operation: "ping_host" },
        { ...widget, key: "writes", operation: touchSpec.id },
      ],
    },
    operations: [...base.operations, touch],
  };
  const installation: Installation = {
    id: "i1",
    workspaceId: WORKSPACE,
    app: base.manifest.id,
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: [],
    grantedForVersion: base.manifest.version,
    grantedBy: "u1",
    grantedAt: NOW,
    installedVersion: base.manifest.version,
    installedBy: "u1",
    statusChangedAt: NOW,
    purgeAfter: null,
    purgedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  };
  return {
    miniApp,
    installation,
    status: "installed",
    choice: null,
    accessible: true,
    shown: true,
  };
}

describe("host widget sources", () => {
  test("a declared widget whose operation writes is never offered, even if it takes no input", async () => {
    const app = callerApp();
    const sources = createHostWidgetSources({
      callerApps: {
        load: async () => ({
          membership: { workspaceId: WORKSPACE, userId: "u1", role: "owner" },
          apps: [app],
        }),
      },
      operations: { invokeOperation: async () => ({ output: {}, refs: [] }) },
      pages: {
        findNodes: async () => [],
        findPages: async () => [],
        listLiveSpaces: async () => [],
      },
      kinds: PAGE_KIND_ADAPTERS,
    });
    const reach = await sources.reach(buildCallContext({ workspaceId: WORKSPACE }));
    const widgets = reach.apps.get(app.installation.app)?.widgets ?? [];
    expect(widgets.map((widget) => widget.key)).toEqual(["reads"]);
  });
});
