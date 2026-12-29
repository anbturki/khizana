import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import { buildCallContext } from "./call-context";
import { createMemoryAppAccess } from "./memory-app-access";

describe("memory app access", () => {
  const access = createMemoryAppAccess({
    "ws-a": { role: "editor", accessible: new Set(["fixture"]), shown: new Set() },
  });

  test("returns the configured access for a member workspace", async () => {
    const result = await access.forCaller(buildCallContext({ workspaceId: "ws-a" }));
    expect([...result.accessible]).toEqual(["fixture"]);
    expect(result.role).toBe("editor");
  });

  test("another workspace is not found", async () => {
    const attempt = access.forCaller(buildCallContext({ workspaceId: "ws-b" }));
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });
});
