import { describe, expect, test } from "bun:test";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import type { CatalogEntry, Installation } from "./api";
import {
  grantedOptional,
  hasChanges,
  permissionChanges,
  REQUIRED_STATES,
  requiredRows,
} from "./permission-review";

const ENTRY: CatalogEntry = {
  ...FIXTURE_ENTRY,
  permissions: {
    required: ["search.write", "files.read"],
    optional: ["notify.send", "references.read"],
  },
};

function installation(overrides: Partial<Installation>): Installation {
  return { ...installationOf("fixture", "Fixture"), ...overrides };
}

describe("permission review", () => {
  test("required permissions show as granted, or new when the version added them", () => {
    const waiting = installation({
      status: "needs_consent",
      grantedPermissions: ["search.write"],
      missingPermissions: ["files.read"],
    });
    expect(requiredRows(ENTRY, waiting)).toEqual([
      { permission: "search.write", state: REQUIRED_STATES.granted },
      { permission: "files.read", state: REQUIRED_STATES.new },
    ]);
  });

  test("optional permissions start ticked when the installation holds them", () => {
    const held = installation({ grantedPermissions: ["search.write", "notify.send"] });
    expect(grantedOptional(ENTRY, held)).toEqual(["notify.send"]);
  });

  test("saving grants the missing required ones plus newly ticked optional ones", () => {
    const waiting = installation({
      status: "needs_consent",
      grantedPermissions: ["search.write"],
      missingPermissions: ["files.read"],
    });
    expect(permissionChanges(ENTRY, waiting, ["references.read"])).toEqual({
      grant: ["files.read", "references.read"],
      revoke: [],
    });
  });

  test("unticking a held optional permission revokes it; an untouched draft changes nothing", () => {
    const held = installation({
      grantedPermissions: ["search.write", "files.read", "notify.send"],
    });
    const unticked = permissionChanges(ENTRY, held, []);
    expect(unticked).toEqual({ grant: [], revoke: ["notify.send"] });
    expect(hasChanges(permissionChanges(ENTRY, held, ["notify.send"]))).toBe(false);
  });
});
