import { describe, expect, test } from "bun:test";
import { HOST_LIMITS } from "@khizana/shared/host";
import { createMemoryAuditLog } from "../../audit/testing/memory-audit";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createMemoryMemberHomes } from "../testing/memory-member-homes";
import { createMemoryMembership } from "../testing/memory-membership";
import { createUnwiredDirectory } from "../testing/unwired-directory";
import type { WorkspaceMember } from "./directory-port";
import { createWorkspaceUseCases } from "./workspace-use-cases";

const WORKSPACE = "ws-1";
const OWNER = "user-owner";
const LEAVING = "user-leaving";
const CREDENTIALS = { headers: new Headers() };
const LEAVING_MEMBER: WorkspaceMember = {
  id: "member-leaving",
  userId: LEAVING,
  name: "Leaving",
  email: "leaving@example.test",
  role: "editor",
  joinedAt: new Date(0),
};

function setup(options: { readonly directoryFails?: boolean } = {}) {
  const homes = createMemoryMemberHomes();
  const audit = createMemoryAuditLog();
  const fail = async () => {
    throw new Error("directory refused");
  };
  const directory = {
    ...createUnwiredDirectory(),
    findMember: async () => LEAVING_MEMBER,
    removeMember: options.directoryFails ? fail : async () => {},
    leave: async () => LEAVING_MEMBER.id,
  };
  const uow = createMemoryUnitOfWork((tx) => ({
    audit: audit.inTransaction(tx),
    memberHomes: homes,
  }));
  const workspaces = createWorkspaceUseCases({
    membership: createMemoryMembership([
      { workspaceId: WORKSPACE, userId: OWNER, role: "owner" },
      { workspaceId: WORKSPACE, userId: LEAVING, role: "editor" },
    ]),
    directory,
    uow,
    failureSink: audit.sink,
    clock: () => new Date(0),
    limits: HOST_LIMITS,
  });
  const ctx = (userId: string) =>
    buildCallContext({ workspaceId: WORKSPACE, actor: userActor(userId) });
  return { homes, audit, workspaces, ctx };
}

describe("a member leaving a workspace takes their home with them", () => {
  test("removing a member removes their home in the same unit of work", async () => {
    const h = setup();
    await h.workspaces.removeMember(h.ctx(OWNER), CREDENTIALS, { memberId: LEAVING_MEMBER.id });
    expect(h.homes.removed).toEqual([`${WORKSPACE}/${LEAVING}`]);
    expect(h.audit.events.map((event) => event.action)).toEqual(["member.removed"]);
  });

  test("leaving removes the leaver's own home", async () => {
    const h = setup();
    await h.workspaces.leave(h.ctx(LEAVING), CREDENTIALS);
    expect(h.homes.removed).toEqual([`${WORKSPACE}/${LEAVING}`]);
  });

  test("a removal the directory refuses keeps the home", async () => {
    const h = setup({ directoryFails: true });
    const attempt = h.workspaces.removeMember(h.ctx(OWNER), CREDENTIALS, {
      memberId: LEAVING_MEMBER.id,
    });
    await expect(attempt).rejects.toThrow("directory refused");
    expect(h.homes.removed).toEqual([]);
  });
});
