import { describe, expect, test } from "bun:test";
import {
  ACTIVATION_POLICIES,
  type ActivationPolicy,
  EFFECTIVE_STATUSES,
  MEMBER_CHOICES,
  type MemberChoice,
  MINI_APP_AUDIENCES,
  WORKSPACE_ROLES,
} from "@khizana/shared/host";
import { MINI_APP_SCOPE_ALL, type MiniAppScope } from "../../shared/call-context";
import { type AccessInput, canAccess, isShown } from "./access";

const CHOICES: readonly (MemberChoice | null)[] = [null, ...MEMBER_CHOICES];

describe("isShown", () => {
  const expected: Record<ActivationPolicy, Record<string, boolean>> = {
    required: { none: true, shown: true, hidden: true },
    default_on: { none: true, shown: true, hidden: false },
    opt_in: { none: false, shown: true, hidden: false },
  };

  const cells = ACTIVATION_POLICIES.flatMap((policy) =>
    CHOICES.map((choice) => ({ policy, choice })),
  );

  test.each(cells)("$policy with choice $choice", ({ policy, choice }) => {
    expect(isShown(policy, choice)).toBe(expected[policy][choice ?? "none"] ?? false);
  });

  test("covers every policy and choice", () => {
    expect(cells).toHaveLength(ACTIVATION_POLICIES.length * CHOICES.length);
  });
});

describe("canAccess", () => {
  const scopes: readonly MiniAppScope[] = [MINI_APP_SCOPE_ALL, ["fixture"], ["other"], []];
  const cells = EFFECTIVE_STATUSES.flatMap((status) =>
    MINI_APP_AUDIENCES.flatMap((audience) =>
      WORKSPACE_ROLES.flatMap((role) => scopes.map((scope) => ({ status, audience, role, scope }))),
    ),
  );

  const ALLOWED: readonly Omit<AccessInput, "app">[] = [
    { status: "installed", audience: "all_members", role: "owner", scope: MINI_APP_SCOPE_ALL },
    { status: "installed", audience: "all_members", role: "owner", scope: ["fixture"] },
    { status: "installed", audience: "all_members", role: "editor", scope: MINI_APP_SCOPE_ALL },
    { status: "installed", audience: "all_members", role: "editor", scope: ["fixture"] },
    { status: "installed", audience: "all_members", role: "viewer", scope: MINI_APP_SCOPE_ALL },
    { status: "installed", audience: "all_members", role: "viewer", scope: ["fixture"] },
    { status: "installed", audience: "owners_only", role: "owner", scope: MINI_APP_SCOPE_ALL },
    { status: "installed", audience: "owners_only", role: "owner", scope: ["fixture"] },
  ];

  test("allows exactly the installed, audience-admitted, in-scope cells", () => {
    const allowed = cells.filter((cell) => canAccess({ ...cell, app: "fixture" }));
    expect(allowed).toEqual([...ALLOWED]);
  });

  test("covers the whole matrix", () => {
    expect(cells).toHaveLength(
      EFFECTIVE_STATUSES.length *
        MINI_APP_AUDIENCES.length *
        WORKSPACE_ROLES.length *
        scopes.length,
    );
  });

  test("hiding never removes access", () => {
    const hiddenYetAccessible = canAccess({
      status: "installed",
      audience: "all_members",
      role: "viewer",
      app: "fixture",
      scope: MINI_APP_SCOPE_ALL,
    });
    expect(
      hiddenYetAccessible && !isShown("opt_in", null) && !isShown("default_on", "hidden"),
    ).toBe(true);
  });
});
