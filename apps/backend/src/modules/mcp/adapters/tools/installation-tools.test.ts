import { describe, expect, mock, test } from "bun:test";
import type { WorkspaceRole } from "@khizana/shared/host";
import type { InstallationUseCases } from "../../../mini-apps/core/installation-use-cases";
import type { CatalogEntry, InstallationView } from "../../../mini-apps/core/views";
import { MCP_CALL_OUTCOMES } from "../../core/server-port";
import { errorMessageOf, outputOf, toolGateway } from "../../testing/tool-gateway";
import {
  APP_STATUS_ACTIONS,
  createInstallationTools,
  INSTALLATION_TOOL_NAMES,
  PERMISSION_ACTIONS,
} from "./installation-tools";

const VIEW: InstallationView = {
  app: "fixture",
  name: "Fixture",
  accent: "olive",
  status: "installed",
  audience: "all_members",
  activationPolicy: "default_on",
  settings: null,
  grantedPermissions: ["references.read"],
  missingPermissions: [],
  installedVersion: "1.0.0",
  availableVersion: "1.0.0",
  memberChoice: null,
  accessible: true,
  shown: true,
  statusChangedAt: "2026-09-28T00:00:00.000Z",
  purgeAfter: null,
};

const ENTRY: CatalogEntry = {
  app: "fixture",
  name: "Fixture",
  shortName: "Fix",
  description: "A test app.",
  icon: "flask",
  accent: "amber",
  version: "1.0.0",
  sensitivity: "normal",
  permissions: { required: ["references.read"], optional: ["search.write"] },
  tools: [],
};

function fakeInstallations() {
  const view = async () => VIEW;
  return {
    listCatalog: mock<InstallationUseCases["listCatalog"]>(() => [ENTRY]),
    install: mock<InstallationUseCases["install"]>(view),
    configure: mock<InstallationUseCases["configure"]>(view),
    enable: mock<InstallationUseCases["enable"]>(view),
    disable: mock<InstallationUseCases["disable"]>(view),
    uninstall: mock<InstallationUseCases["uninstall"]>(view),
    grantPermissions: mock<InstallationUseCases["grantPermissions"]>(view),
    revokePermissions: mock<InstallationUseCases["revokePermissions"]>(view),
    setMemberChoice: mock<InstallationUseCases["setMemberChoice"]>(view),
    schedulePurge: mock<InstallationUseCases["schedulePurge"]>(view),
    cancelPurge: mock<InstallationUseCases["cancelPurge"]>(view),
  };
}

function gatewayFor(role: WorkspaceRole, installations = fakeInstallations()) {
  return toolGateway(createInstallationTools({ installations }), { role });
}

const OWNER_WRITES = [
  INSTALLATION_TOOL_NAMES.install,
  INSTALLATION_TOOL_NAMES.configure,
  INSTALLATION_TOOL_NAMES.changeStatus,
  INSTALLATION_TOOL_NAMES.changePermissions,
  INSTALLATION_TOOL_NAMES.deleteData,
];

describe("which installation tools a member sees", () => {
  test("an owner sees them all; the owner-only writes are destructive", async () => {
    const listed = await gatewayFor("owner").listed();
    expect(listed.map((tool) => tool.name).sort()).toEqual(
      Object.values(INSTALLATION_TOOL_NAMES).sort(),
    );
    const destructive = listed.filter((tool) => tool.annotations.destructiveHint);
    expect(destructive.map((tool) => tool.name).sort()).toEqual([...OWNER_WRITES].sort());
  });

  test("an editor or a viewer sees the catalog and their own visibility only", async () => {
    for (const role of ["editor", "viewer"] as const) {
      const installations = fakeInstallations();
      const gateway = gatewayFor(role, installations);
      expect((await gateway.listed()).map((tool) => tool.name).sort()).toEqual(
        [INSTALLATION_TOOL_NAMES.catalog, INSTALLATION_TOOL_NAMES.setVisibility].sort(),
      );
      const args = { app: "fixture", action: "disable", confirm: true };
      const outcome = await gateway.call(INSTALLATION_TOOL_NAMES.changeStatus, args);
      expect(outcome.kind).toBe(MCP_CALL_OUTCOMES.unknownTool);
      expect(installations.disable).not.toHaveBeenCalled();
    }
  });
});

describe("platform_change_app_status", () => {
  test("each action runs the matching use case with the app", async () => {
    for (const action of APP_STATUS_ACTIONS) {
      const installations = fakeInstallations();
      const args = { app: "fixture", action, confirm: true };
      await gatewayFor("owner", installations).call(INSTALLATION_TOOL_NAMES.changeStatus, args);
      expect(installations[action].mock.calls[0]?.[1]).toEqual({ app: "fixture" });
    }
  });

  test("without confirm: true nothing runs", async () => {
    const installations = fakeInstallations();
    const outcome = await gatewayFor("owner", installations).call(
      INSTALLATION_TOOL_NAMES.changeStatus,
      { app: "fixture", action: "uninstall" },
    );
    expect(errorMessageOf(outcome)).toContain("confirm");
    expect(installations.uninstall).not.toHaveBeenCalled();
  });
});

describe("platform_change_app_permissions", () => {
  test("grant and revoke reach their own use case", async () => {
    const calls = { grant: "grantPermissions", revoke: "revokePermissions" } as const;
    for (const action of PERMISSION_ACTIONS) {
      const installations = fakeInstallations();
      const args = { app: "fixture", action, permissions: ["search.write"], confirm: true };
      await gatewayFor("owner", installations).call(
        INSTALLATION_TOOL_NAMES.changePermissions,
        args,
      );
      expect(installations[calls[action]].mock.calls[0]?.[1]).toEqual({
        app: "fixture",
        permissions: ["search.write"],
      });
    }
  });

  test("an unknown permission is refused before the use case", async () => {
    const installations = fakeInstallations();
    const args = { app: "fixture", action: "grant", permissions: ["root"], confirm: true };
    const outcome = await gatewayFor("owner", installations).call(
      INSTALLATION_TOOL_NAMES.changePermissions,
      args,
    );
    expect(errorMessageOf(outcome)).toContain("permissions");
    expect(installations.grantPermissions).not.toHaveBeenCalled();
  });
});

describe("platform_list_app_catalog", () => {
  test("returns every catalog entry with its permissions", async () => {
    const output = outputOf(await gatewayFor("viewer").call(INSTALLATION_TOOL_NAMES.catalog, {}));
    expect(output).toEqual({ items: [ENTRY] });
  });
});
