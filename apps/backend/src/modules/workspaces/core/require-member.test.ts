import { describe, expect, test } from "bun:test";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryMembership } from "../testing/memory-membership";
import { requireMember } from "./require-member";

const WS = "ws-a";
const OWNER = "u-owner";
const membership = createMemoryMembership([{ workspaceId: WS, userId: OWNER, role: "owner" }]);

function ownerCall(roleCap?: "editor" | "viewer" | "owner") {
  return buildCallContext({ workspaceId: WS, actor: userActor(OWNER), roleCap });
}

describe("requireMember", () => {
  test("without a cap the member keeps their own role", async () => {
    expect((await requireMember(membership, ownerCall(), "viewer")).role).toBe("owner");
  });

  test("a cap lowers the role every caller downstream sees", async () => {
    expect((await requireMember(membership, ownerCall("editor"), "viewer")).role).toBe("editor");
  });

  test("a cap never raises a role", async () => {
    const viewer = createMemoryMembership([{ workspaceId: WS, userId: OWNER, role: "viewer" }]);
    expect((await requireMember(viewer, ownerCall("owner"), "viewer")).role).toBe("viewer");
  });

  test("a capped role below the minimum is refused", async () => {
    await expect(requireMember(membership, ownerCall("editor"), "owner")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  test("a non-member is not found, cap or not", async () => {
    const stranger = buildCallContext({
      workspaceId: "ws-b",
      actor: userActor(OWNER),
      roleCap: "editor",
    });
    await expect(requireMember(membership, stranger, "viewer")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
