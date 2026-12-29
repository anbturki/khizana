import { describe, expect, test } from "bun:test";
import { screen } from "@testing-library/react";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders, TEAM_WORKSPACE, TEST_USER } from "@/test/render";
import { MembersPanel } from "./members-panel";

const NOW = "2026-09-27T10:00:00.000Z";
const INVITATIONS_PATH = "/api/auth/organization/list-invitations";

function member(id: string, userId: string, name: string, role: string) {
  return { id, userId, name, email: `${name.toLowerCase()}@example.test`, role, joinedAt: NOW };
}

const INVITATION = {
  id: "i1",
  organizationId: "w1",
  email: "new@example.test",
  role: "editor",
  status: "pending",
  inviterId: TEST_USER.id,
  expiresAt: "2026-09-29T10:00:00.000Z",
  createdAt: NOW,
};

function routes(members: unknown[], invitations: unknown[] = []) {
  return stubFetch((call: StubbedCall) => {
    if (new URL(call.url).pathname === INVITATIONS_PATH) return json(invitations);
    return json({ object: "list", data: members, hasMore: false, nextCursor: null });
  });
}

describe("members", () => {
  test("an owner sees every member, can change the others, and can invite", async () => {
    const calls = routes(
      [member("m1", TEST_USER.id, "Sam", "owner"), member("m2", "u2", "Sara", "viewer")],
      [INVITATION],
    );
    renderWithProviders(<MembersPanel />);
    expect(await screen.findByText("Sara")).toBeDefined();
    expect(screen.getByText("You")).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Role for Sara" })).toBeDefined();
    expect(screen.queryByRole("combobox", { name: "Role for Sam" })).toBeNull();
    expect(screen.getByRole("button", { name: "Invite member" })).toBeDefined();
    expect(await screen.findByText("new@example.test")).toBeDefined();
    expect(screen.getByRole("button", { name: "Leave workspace" })).toBeDefined();
    const membersCall = calls.find((call) => call.url.includes("/members"));
    expect(new URL(membersCall?.url ?? "").pathname).toBe("/api/workspaces/w1/members");
  });

  test("a viewer reads the list but changes nothing", async () => {
    routes([member("m1", "u2", "Sara", "owner"), member("m2", TEST_USER.id, "Sam", "viewer")]);
    renderWithProviders(<MembersPanel />, { workspace: { ...TEAM_WORKSPACE, role: "viewer" } });
    expect(await screen.findByText("Sara")).toBeDefined();
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
  });

  test("the personal workspace cannot be shared or left", async () => {
    routes([member("m1", TEST_USER.id, "Sam", "owner")]);
    renderWithProviders(<MembersPanel />, {
      workspace: { ...TEAM_WORKSPACE, slug: "personal-u1", personal: true },
    });
    expect(await screen.findByText(/This is your personal workspace/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Leave workspace" })).toBeNull();
    expect(screen.queryByText("Only you so far")).toBeNull();
  });

  test("an owner alone in a shared workspace is invited to invite", async () => {
    routes([member("m1", TEST_USER.id, "Sam", "owner")]);
    renderWithProviders(<MembersPanel />);
    expect(await screen.findByText("Only you so far")).toBeDefined();
  });

  test("a failed member load shows the error", async () => {
    stubFetch(() => json({ message: "Members are unavailable." }, 500));
    renderWithProviders(<MembersPanel />);
    expect(await screen.findByText("Members are unavailable.")).toBeDefined();
  });
});
