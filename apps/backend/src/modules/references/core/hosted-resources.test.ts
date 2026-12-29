import { describe, expect, test } from "bun:test";
import { PLATFORM_APP } from "@khizana/shared/host";
import { MINI_APP_SCOPE_ALL, type MiniAppScope } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { withHostedApps } from "./hosted-resources";

const base = {
  async forCaller() {
    return { role: "editor" as const, accessible: new Set(["gym"]), shown: new Set(["gym"]) };
  },
};

async function accessFor(scope: MiniAppScope) {
  const ctx = buildCallContext({ workspaceId: "w1", miniAppScope: scope });
  return withHostedApps(base, [PLATFORM_APP]).forCaller(ctx);
}

describe("hosted apps in a caller's access", () => {
  test("a caller reaching every app reaches the host's own resources too", async () => {
    expect((await accessFor(MINI_APP_SCOPE_ALL)).accessible.has(PLATFORM_APP)).toBe(true);
  });

  test("a caller narrowed to certain apps does not, unless the list names the platform", async () => {
    const narrowed = await accessFor(["callpractice"]);
    expect(narrowed.accessible.has(PLATFORM_APP)).toBe(false);
    expect(narrowed.shown.has(PLATFORM_APP)).toBe(false);
    expect((await accessFor([PLATFORM_APP])).accessible.has(PLATFORM_APP)).toBe(true);
  });
});
