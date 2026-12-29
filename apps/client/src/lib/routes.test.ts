import { describe, expect, test } from "bun:test";
import { authConfig } from "./auth-config";
import {
  appEntryPath,
  isSectionActive,
  RETURN_PARAM,
  signInPath,
  WORKSPACE_SECTIONS,
  type WorkspaceSection,
  workspacePath,
} from "./routes";

describe("web routes", () => {
  test("a workspace's pages sit under its slug", () => {
    expect(workspacePath("personal-u1")).toBe("/personal-u1");
    expect(workspacePath("team", "apps")).toBe("/team/apps");
    expect(workspacePath("team", "notifications")).toBe("/team/notifications");
    expect(workspacePath("team", "activity")).toBe("/team/activity");
  });

  test("no route a user sees carries an internal mount", () => {
    const sections = Object.keys(WORKSPACE_SECTIONS) as WorkspaceSection[];
    for (const section of sections) expect(workspacePath("team", section)).not.toContain("/api");
  });

  test("an app links to its row on the Apps page", () => {
    expect(appEntryPath("team", "fixture")).toBe("/team/apps#app-fixture");
  });

  test("home lights up only on itself; other sections also cover their sub-pages", () => {
    expect(isSectionActive("/team", "team", "home")).toBe(true);
    expect(isSectionActive("/team/activity", "team", "home")).toBe(false);
    expect(isSectionActive("/team/apps/x", "team", "apps")).toBe(true);
    expect(isSectionActive("/team/apps", "team", "apps")).toBe(true);
    expect(isSectionActive("/team/appsx", "team", "apps")).toBe(false);
  });

  test("sign-in returns to the page that sent the user there", () => {
    expect(signInPath()).toBe("/sign-in");
    expect(signInPath("/")).toBe("/sign-in");
    expect(signInPath("/team/activity")).toBe("/sign-in?next=%2Fteam%2Factivity");
  });

  test("the return parameter is the one the sign-in screens read", () => {
    expect(RETURN_PARAM).toBe(authConfig.redirect.param);
  });
});
