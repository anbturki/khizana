import { describe, expect, test } from "bun:test";
import { NEEDS_CONSENT } from "@khizana/shared/host";
import { coversRequired, effectiveStatus, missingRequired } from "./grant";

describe("coversRequired", () => {
  test("a grant with every required permission covers it", () => {
    expect(coversRequired(["references.read", "search.write"], ["references.read"])).toBe(true);
  });

  test("a grant missing a required permission does not", () => {
    expect(coversRequired(["search.write"], ["references.read", "search.write"])).toBe(false);
    expect(missingRequired(["search.write"], ["references.read", "search.write"])).toEqual([
      "references.read",
    ]);
  });

  test("nothing required is always covered", () => {
    expect(coversRequired([], [])).toBe(true);
  });
});

describe("effectiveStatus", () => {
  test("an installed app whose grant covers the manifest is installed", () => {
    const status = effectiveStatus(
      { status: "installed", grantedPermissions: ["references.read"] },
      ["references.read"],
    );
    expect(status).toBe("installed");
  });

  test("an installed app whose manifest now requires more needs consent", () => {
    const status = effectiveStatus(
      { status: "installed", grantedPermissions: ["references.read"] },
      ["references.read", "search.write"],
    );
    expect(status).toBe(NEEDS_CONSENT);
  });

  test.each(["disabled", "uninstalled"] as const)("a %s app keeps its stored status", (stored) => {
    expect(effectiveStatus({ status: stored, grantedPermissions: [] }, ["references.read"])).toBe(
      stored,
    );
  });
});
