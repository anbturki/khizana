import { describe, expect, test } from "bun:test";
import type { MembershipGuard, MembershipRequirement } from "@anbase/auth";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { ORGANIZATION_ROLES } from "../../../lib/auth-organization";
import { createOrganizationMembership } from "./better-auth-organization";

function recordingGuard(answer: () => Promise<{ role: WorkspaceRole }>) {
  const asked: MembershipRequirement<WorkspaceRole>[] = [];
  const guard: MembershipGuard<WorkspaceRole> = {
    roles: WORKSPACE_ROLES,
    async require(requirement) {
      asked.push(requirement);
      const { role } = await answer();
      return { organizationId: requirement.organizationId, userId: requirement.userId, role };
    },
  };
  return { guard, asked };
}

describe("organization membership", () => {
  test("the organization roles are the workspace roles, in the same rank order", () => {
    expect([...ORGANIZATION_ROLES]).toEqual([...WORKSPACE_ROLES]);
  });

  test("asks the guard for the workspace as the organization and returns the member's role", async () => {
    const { guard, asked } = recordingGuard(async () => ({ role: "editor" }));
    const membership = createOrganizationMembership(guard);

    const found = await membership.require({
      workspaceId: "org-1",
      userId: "user-1",
      minRole: "viewer",
    });

    expect(asked).toEqual([{ organizationId: "org-1", userId: "user-1", minimumRole: "viewer" }]);
    expect(found).toEqual({ workspaceId: "org-1", userId: "user-1", role: "editor" });
  });

  test.each([
    { name: "a non-member", error: new NotFoundError() },
    { name: "a member below the role", error: new ForbiddenError() },
  ])("passes the guard's refusal of $name through unchanged", async ({ error }) => {
    const { guard } = recordingGuard(async () => {
      throw error;
    });
    const attempt = createOrganizationMembership(guard).require({
      workspaceId: "org-1",
      userId: "user-1",
      minRole: "owner",
    });

    await expect(attempt).rejects.toBe(error);
  });
});
