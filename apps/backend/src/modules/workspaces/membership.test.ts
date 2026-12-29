import { describe, expect, test } from "bun:test";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { createDenyAllMembership } from "./adapters/deny-all";
import { meetsRole } from "./core/membership-port";
import { createMemoryMembership } from "./testing/memory-membership";

describe("meetsRole", () => {
  const expected: Record<WorkspaceRole, readonly WorkspaceRole[]> = {
    owner: ["owner", "editor", "viewer"],
    editor: ["editor", "viewer"],
    viewer: ["viewer"],
  };

  test.each([...WORKSPACE_ROLES])("%s meets exactly the roles at or below it", (role) => {
    expect(WORKSPACE_ROLES.filter((minRole) => meetsRole(role, minRole))).toEqual([
      ...expected[role],
    ]);
  });
});

describe("deny_all membership", () => {
  test.each([...WORKSPACE_ROLES])("denies as not found at min role %s", async (minRole) => {
    const attempt = createDenyAllMembership().require({
      workspaceId: "ws-1",
      userId: "user-1",
      minRole,
    });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("memory membership", () => {
  const membership = createMemoryMembership([
    { workspaceId: "ws-a", userId: "user-1", role: "editor" },
  ]);

  test("returns the membership when the role is enough", async () => {
    const found = await membership.require({
      workspaceId: "ws-a",
      userId: "user-1",
      minRole: "viewer",
    });
    expect(found).toEqual({ workspaceId: "ws-a", userId: "user-1", role: "editor" });
  });

  test("a role below the minimum is forbidden", async () => {
    const attempt = membership.require({ workspaceId: "ws-a", userId: "user-1", minRole: "owner" });
    await expect(attempt).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("another workspace is not found, whatever the role asked", async () => {
    const attempt = membership.require({
      workspaceId: "ws-b",
      userId: "user-1",
      minRole: "viewer",
    });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test("another user in the same workspace is not found", async () => {
    const attempt = membership.require({
      workspaceId: "ws-a",
      userId: "user-2",
      minRole: "viewer",
    });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test("add and remove change the answer", async () => {
    const local = createMemoryMembership();
    local.add({ workspaceId: "ws-c", userId: "user-3", role: "viewer" });
    await expect(
      local.require({ workspaceId: "ws-c", userId: "user-3", minRole: "viewer" }),
    ).resolves.toMatchObject({
      role: "viewer",
    });
    local.remove("ws-c", "user-3");
    await expect(
      local.require({ workspaceId: "ws-c", userId: "user-3", minRole: "viewer" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
