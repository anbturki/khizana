import { describe, expect, test } from "bun:test";
import {
  filterSections,
  parentOf,
  readSettingsView,
  SETTINGS_GROUPS,
  type SettingsSection,
  sectionOf,
  settingsHref,
} from "./sections";

describe("settings sections", () => {
  test("the URL names a known section or subview, or none", () => {
    expect(readSettingsView(new URLSearchParams("?settings=members"))).toBe("members");
    expect(readSettingsView(new URLSearchParams("?settings=integrations"))).toBe("integrations");
    expect(readSettingsView(new URLSearchParams("?settings=telegram"))).toBe("telegram");
    expect(readSettingsView(new URLSearchParams("?settings"))).toBeNull();
    expect(readSettingsView(new URLSearchParams("?settings=billing"))).toBeNull();
    expect(readSettingsView(new URLSearchParams("?settings=toString"))).toBeNull();
    expect(readSettingsView(new URLSearchParams(""))).toBeNull();
  });

  test("a subview sits in its section and steps back to it", () => {
    expect(sectionOf("telegram")).toBe("integrations");
    expect(parentOf("telegram")).toBe("integrations");
    expect(sectionOf("members")).toBe("members");
    expect(parentOf("members")).toBeNull();
  });

  test("a settings link opens the dialog over the workspace home", () => {
    expect(settingsHref("team", "agents")).toBe("/team?settings=agents");
    expect(settingsHref("team", "telegram")).toBe("/team?settings=telegram");
  });

  test("searching narrows the sections by label", () => {
    const labelOf = (section: SettingsSection) =>
      section === "agents" ? "Connected agents" : section;
    expect(filterSections(SETTINGS_GROUPS.workspace, labelOf, "AGENT")).toEqual(["agents"]);
    expect(filterSections(SETTINGS_GROUPS.workspace, labelOf, " ")).toEqual([
      ...SETTINGS_GROUPS.workspace,
    ]);
  });
});
