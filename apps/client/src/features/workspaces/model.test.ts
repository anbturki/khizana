import { describe, expect, test } from "bun:test";
import {
  assignableRoles,
  canChangeMember,
  canManageApps,
  canManageMembers,
  highestRole,
  homeWorkspace,
  personalSlug,
} from "./model";

const personal = { id: "w1", name: "Sam", slug: personalSlug("u1") };
const team = { id: "w2", name: "Team", slug: "team" };

describe("workspace roles", () => {
  test("the highest known role of a comma-joined value wins", () => {
    expect(highestRole("viewer, editor")).toBe("editor");
    expect(highestRole("owner")).toBe("owner");
    expect(highestRole("admin")).toBeNull();
  });

  test("nobody hands out a role above their own", () => {
    expect(assignableRoles("owner")).toEqual(["owner", "editor", "viewer"]);
    expect(assignableRoles("editor")).toEqual(["editor", "viewer"]);
    expect(assignableRoles("viewer")).toEqual(["viewer"]);
  });

  test("editors manage members up to their own rank; viewers manage none", () => {
    expect(canManageMembers("viewer")).toBe(false);
    expect(canChangeMember("editor", "viewer")).toBe(true);
    expect(canChangeMember("editor", "owner")).toBe(false);
    expect(canChangeMember("viewer", "viewer")).toBe(false);
  });

  test("only owners manage apps", () => {
    expect(canManageApps("owner")).toBe(true);
    expect(canManageApps("editor")).toBe(false);
  });
});

describe("home workspace", () => {
  test("a signed-in user lands in their own workspace", () => {
    expect(homeWorkspace([team, personal], "u1")).toEqual(personal);
  });

  test("control: without one, the first workspace they belong to", () => {
    expect(homeWorkspace([team], "u1")).toEqual(team);
    expect(homeWorkspace([], "u1")).toBeNull();
  });
});
