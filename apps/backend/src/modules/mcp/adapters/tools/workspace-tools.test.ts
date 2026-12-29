import { describe, expect, mock, test } from "bun:test";
import { HOST_LIMITS, type WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { createMemoryAuditLog } from "../../../audit/testing/memory-audit";
import { createMemoryUnitOfWork } from "../../../shared/testing/memory-unit-of-work";
import type {
  WorkspaceDirectoryPort,
  WorkspaceMember,
} from "../../../workspaces/core/directory-port";
import { createWorkspaceUseCases } from "../../../workspaces/core/workspace-use-cases";
import { createMemoryMemberHomes } from "../../../workspaces/testing/memory-member-homes";
import { createMemoryMembership } from "../../../workspaces/testing/memory-membership";
import { createUnwiredDirectory } from "../../../workspaces/testing/unwired-directory";
import {
  errorMessageOf,
  outputOf,
  TOOL_TEST_USER,
  TOOL_TEST_WORKSPACE,
  toolGateway,
} from "../../testing/tool-gateway";
import { createWorkspaceTools, WORKSPACE_TOOL_NAMES } from "./workspace-tools";

const OTHER_WORKSPACE = "ws-b";
const CREATED = new Date("2026-09-01T00:00:00Z");
const limits = { ...HOST_LIMITS, directoryMaxPageSize: 2 };

function member(id: string, role: WorkspaceRole, minute: number): WorkspaceMember {
  return {
    id,
    userId: `user-${id}`,
    name: `Member ${id}`,
    email: `${id}@example.com`,
    role,
    joinedAt: new Date(CREATED.getTime() + minute * 60_000),
  };
}

const MEMBERS: Readonly<Record<string, readonly WorkspaceMember[]>> = {
  [TOOL_TEST_WORKSPACE]: [
    member("m-1", "owner", 1),
    member("m-2", "editor", 2),
    member("m-3", "viewer", 3),
  ],
  [OTHER_WORKSPACE]: [member("m-9", "owner", 1)],
};

// The cursor is the index of the next member: enough to page in a test.
function fakeDirectory() {
  const listMembers = mock<WorkspaceDirectoryPort["listMembers"]>(async (workspaceId, page) => {
    const all = MEMBERS[workspaceId] ?? [];
    const start = Number(page.cursor ?? "0");
    const items = all.slice(start, start + page.limit);
    const next = start + items.length;
    const hasMore = next < all.length;
    return { items, hasMore, nextCursor: hasMore ? String(next) : null };
  });
  const find = mock<WorkspaceDirectoryPort["find"]>(async (workspaceId) => ({
    id: workspaceId,
    name: `Workspace ${workspaceId}`,
    createdAt: CREATED,
  }));
  return { ...createUnwiredDirectory(), listMembers, find };
}

function gatewayFor(role: WorkspaceRole | null, directory = fakeDirectory()) {
  const membership = createMemoryMembership();
  if (role !== null)
    membership.add({ workspaceId: TOOL_TEST_WORKSPACE, userId: TOOL_TEST_USER, role });
  const audit = createMemoryAuditLog();
  const workspaces = createWorkspaceUseCases({
    membership,
    directory,
    uow: createMemoryUnitOfWork((tx) => ({
      audit: audit.inTransaction(tx),
      memberHomes: createMemoryMemberHomes(),
    })),
    failureSink: audit.sink,
    clock: () => CREATED,
    limits,
  });
  return toolGateway(createWorkspaceTools({ workspaces, limits }), { role: role ?? "viewer" });
}

const memberPage = z.object({
  items: z.array(z.object({ memberId: z.string(), email: z.string(), joinedAt: z.string() })),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});

describe("platform_get_workspace", () => {
  test("a viewer sees the bound workspace with their own role", async () => {
    const output = outputOf(await gatewayFor("viewer").call(WORKSPACE_TOOL_NAMES.get, {}));
    expect(output).toEqual({
      id: TOOL_TEST_WORKSPACE,
      name: `Workspace ${TOOL_TEST_WORKSPACE}`,
      role: "viewer",
      createdAt: CREATED.toISOString(),
    });
  });

  test("a caller who is not a member is told not found, and the directory is never read", async () => {
    const directory = fakeDirectory();
    const message = errorMessageOf(
      await gatewayFor(null, directory).call(WORKSPACE_TOOL_NAMES.get, {}),
    );
    expect(message).toMatch(/not found/i);
    expect(directory.find).not.toHaveBeenCalled();
  });
});

describe("platform_list_members", () => {
  test("pages through this workspace's members only, nextCursor reading the rest", async () => {
    const gateway = gatewayFor("viewer");
    const first = memberPage.parse(
      outputOf(await gateway.call(WORKSPACE_TOOL_NAMES.listMembers, {})),
    );
    expect(first.items.map((item) => item.memberId)).toEqual(["m-1", "m-2"]);
    expect(first.hasMore).toBe(true);

    const cursor = first.nextCursor ?? "";
    const second = memberPage.parse(
      outputOf(await gateway.call(WORKSPACE_TOOL_NAMES.listMembers, { cursor })),
    );
    expect(second.items.map((item) => item.memberId)).toEqual(["m-3"]);
    expect(second.hasMore).toBe(false);
    expect(second.items[0]?.joinedAt).toBe(new Date(CREATED.getTime() + 180_000).toISOString());
  });

  test("a page larger than the cap is refused before the directory is read", async () => {
    const directory = fakeDirectory();
    const limit = limits.directoryMaxPageSize + 1;
    const message = errorMessageOf(
      await gatewayFor("owner", directory).call(WORKSPACE_TOOL_NAMES.listMembers, { limit }),
    );
    expect(message).toContain("limit");
    expect(directory.listMembers).not.toHaveBeenCalled();
  });

  test("a caller who is not a member is told not found", async () => {
    const directory = fakeDirectory();
    const outcome = await gatewayFor(null, directory).call(WORKSPACE_TOOL_NAMES.listMembers, {});
    expect(errorMessageOf(outcome)).toMatch(/not found/i);
    expect(directory.listMembers).not.toHaveBeenCalled();
  });

  test("each call writes one mcp.tool.called row naming the tool", async () => {
    const gateway = gatewayFor("viewer");
    await gateway.call(WORKSPACE_TOOL_NAMES.listMembers, {});
    expect(gateway.audit.events).toEqual([
      expect.objectContaining({
        action: "mcp.tool.called",
        target: { kind: "mcp_tool", id: WORKSPACE_TOOL_NAMES.listMembers },
        result: "success",
      }),
    ]);
  });
});
