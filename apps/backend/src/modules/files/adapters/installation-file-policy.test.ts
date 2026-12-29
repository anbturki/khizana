import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { HOST_SDK_VERSION, type HostPermission } from "@khizana/host-sdk";
import {
  createFixtureMiniApp,
  FIXTURE_DEFAULTS,
  FIXTURE_FILE_TYPES,
} from "@khizana/mini-app-fixture";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import type { Installation } from "../../mini-apps/core/repositories";
import { createInstallationFilePolicy } from "./installation-file-policy";

const WS = "ws-1";
const NOW = new Date("2026-09-28T10:00:00.000Z");
const WRITE_GRANT: readonly HostPermission[] = [...FIXTURE_DEFAULTS.required, "files.write"];
const infrastructure = {
  logger: createLogger({ name: "files-test", level: "silent" }),
  clock: () => NOW,
};
const catalog = createStaticCatalog([createFixtureMiniApp()], infrastructure, HOST_SDK_VERSION);

function installation(overrides: Partial<Installation> = {}): Installation {
  return {
    id: "inst-1",
    workspaceId: WS,
    app: FIXTURE_DEFAULTS.id,
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: WRITE_GRANT,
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

function policyWith(row: Installation | null) {
  return createInstallationFilePolicy({
    catalog,
    installations: {
      find: async (workspaceId, app) => (workspaceId === WS && app === row?.app ? row : null),
    },
  });
}

describe("installation file policy", () => {
  test("an installed app with files.write gets its manifest's accepted types", async () => {
    const accepted = await policyWith(installation()).acceptedTypes(WS, FIXTURE_DEFAULTS.id);
    expect(accepted).toEqual(FIXTURE_FILE_TYPES);
  });

  test("files.read alone keeps no files", async () => {
    const readOnly = installation({ grantedPermissions: [...FIXTURE_DEFAULTS.required] });
    expect(await policyWith(readOnly).acceptedTypes(WS, FIXTURE_DEFAULTS.id)).toBeNull();
  });

  test("a disabled app, one missing a required grant, or one not installed keeps no files", async () => {
    const disabled = installation({ status: "disabled" });
    const unconsented = installation({ grantedPermissions: ["files.write"] });
    expect(await policyWith(disabled).acceptedTypes(WS, FIXTURE_DEFAULTS.id)).toBeNull();
    expect(await policyWith(unconsented).acceptedTypes(WS, FIXTURE_DEFAULTS.id)).toBeNull();
    expect(await policyWith(null).acceptedTypes(WS, FIXTURE_DEFAULTS.id)).toBeNull();
  });

  test("another workspace or an app outside the catalog keeps no files", async () => {
    const policy = policyWith(installation());
    expect(await policy.acceptedTypes("ws-2", FIXTURE_DEFAULTS.id)).toBeNull();
    expect(await policy.acceptedTypes(WS, "ghost")).toBeNull();
  });
});
