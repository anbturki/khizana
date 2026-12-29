import { describe, expect, test } from "bun:test";
import { DEFAULT_MINI_APP_ACCENT } from "@khizana/shared/host";
import type { CatalogEntry, Installation } from "./api";
import { HOME_CHOICES, homeChoice, LAUNCHER_STATES, launcherApps } from "./status";

function entry(app: string): CatalogEntry {
  return {
    app,
    name: app.toUpperCase(),
    accent: DEFAULT_MINI_APP_ACCENT,
    shortName: app,
    description: "",
    icon: "wallet",
    version: "1.0.0",
    sensitivity: "normal",
    permissions: { required: [], optional: [] },
    tools: [],
  };
}

function installation(app: string, overrides: Partial<Installation>): Installation {
  return {
    app,
    name: app.toUpperCase(),
    accent: DEFAULT_MINI_APP_ACCENT,
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: null,
    grantedPermissions: [],
    missingPermissions: [],
    installedVersion: "1.0.0",
    availableVersion: "1.0.0",
    memberChoice: null,
    accessible: true,
    shown: true,
    statusChangedAt: "2026-11-01T00:00:00.000Z",
    purgeAfter: null,
    ...overrides,
  };
}

const CATALOG = [entry("a"), entry("b"), entry("c"), entry("d")];

describe("launcher apps", () => {
  test("shown apps open; uninstalled and hidden apps stay off the home screen", () => {
    const apps = launcherApps(
      CATALOG,
      [installation("b", {}), installation("c", { shown: false, memberChoice: "hidden" })],
      false,
    );
    expect(apps).toEqual([
      {
        app: "b",
        name: "B",
        icon: "wallet",
        accent: DEFAULT_MINI_APP_ACCENT,
        state: LAUNCHER_STATES.open,
      },
    ]);
  });

  test("an app waiting for consent shows as needing access, in catalog order", () => {
    const waiting = installation("a", { status: "needs_consent", accessible: false, shown: false });
    const apps = launcherApps(CATALOG, [installation("d", {}), waiting], true);
    expect(apps.map(({ app, state }) => [app, state])).toEqual([
      ["a", LAUNCHER_STATES.needsAccess],
      ["d", LAUNCHER_STATES.open],
    ]);
  });

  test("control: an owners-only app waiting for consent stays hidden from other members", () => {
    const waiting = installation("a", {
      status: "needs_consent",
      audience: "owners_only",
      accessible: false,
      shown: false,
    });
    expect(launcherApps(CATALOG, [waiting], false)).toEqual([]);
    expect(launcherApps(CATALOG, [waiting], true)).toHaveLength(1);
  });

  test("a disabled app is not on the home screen", () => {
    const disabled = installation("a", { status: "disabled", accessible: false, shown: false });
    expect(launcherApps(CATALOG, [disabled], true)).toEqual([]);
  });
});

describe("home choice", () => {
  test("an opt-in app a member has not turned on can be shown; a shown one hidden", () => {
    const optIn = installation("a", { activationPolicy: "opt_in", shown: false });
    expect(homeChoice(optIn)).toBe(HOME_CHOICES.show);
    expect(homeChoice(installation("a", {}))).toBe(HOME_CHOICES.hide);
  });

  test("control: a required app, or one the member cannot open, offers no choice", () => {
    expect(homeChoice(installation("a", { activationPolicy: "required" }))).toBeNull();
    expect(homeChoice(installation("a", { accessible: false, shown: false }))).toBeNull();
  });
});
