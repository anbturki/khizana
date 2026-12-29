import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { HOST_SDK_VERSION } from "@khizana/host-sdk";
import { createFixtureMiniApp, FIXTURE_DEFAULTS } from "@khizana/mini-app-fixture";
import type { InstallationStatus } from "@khizana/shared/host";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import type { Installation } from "../../mini-apps/core/repositories";
import { createInstallationNotifyingApps } from "./installation-apps";

const WS = "ws-1";
const NOW = new Date("2026-09-28T10:00:00.000Z");
const infrastructure = {
  logger: createLogger({ name: "notify-test", level: "silent" }),
  clock: () => NOW,
};
const catalog = createStaticCatalog([createFixtureMiniApp()], infrastructure, HOST_SDK_VERSION);

function installation(overrides: Partial<Installation> = {}): Installation {
  return {
    id: "inst-1",
    workspaceId: WS,
    app: FIXTURE_DEFAULTS.id,
    status: "installed",
    audience: "owners_only",
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: [...FIXTURE_DEFAULTS.required],
    grantedForVersion: FIXTURE_DEFAULTS.version,
    grantedBy: "user-1",
    grantedAt: NOW,
    installedVersion: FIXTURE_DEFAULTS.version,
    installedBy: "user-1",
    statusChangedAt: NOW,
    purgeAfter: null,
    purgedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function appsWith(row: Installation | null) {
  return createInstallationNotifyingApps({
    catalog,
    installations: {
      find: async (workspaceId, app) => (workspaceId === WS && app === row?.app ? row : null),
    },
  });
}

describe("installation notifying apps", () => {
  test("an installed app with its grant gives its name and audience", async () => {
    const found = await appsWith(installation()).find(WS, FIXTURE_DEFAULTS.id);
    expect(found).toEqual({ name: `Fixture ${FIXTURE_DEFAULTS.id}`, audience: "owners_only" });
  });

  test.each([
    "disabled",
    "uninstalled",
  ] satisfies InstallationStatus[])("a %s app is not usable", async (status) => {
    expect(await appsWith(installation({ status })).find(WS, FIXTURE_DEFAULTS.id)).toBeNull();
  });

  test("an app whose grant misses a required permission, or outside the catalog, is not usable", async () => {
    const needsConsent = appsWith(installation({ grantedPermissions: [] }));
    expect(await needsConsent.find(WS, FIXTURE_DEFAULTS.id)).toBeNull();
    expect(await appsWith(installation({ app: "gone" })).find(WS, "gone")).toBeNull();
    expect(await appsWith(null).find(WS, FIXTURE_DEFAULTS.id)).toBeNull();
  });
});
