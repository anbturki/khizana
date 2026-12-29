import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import { PLATFORM_APP } from "@khizana/shared/host";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryMembership } from "../../workspaces/testing/memory-membership";
import { createActivityUseCases } from "./activity-use-cases";
import type { AuditFeedPort, AuditFeedQuery, AuditRecord } from "./audit-port";

const LIMITS = { activityPageSize: 25, activityMaxPageSize: 100 };
const AT = new Date("2026-09-27T10:00:00.000Z");

const RECORD: AuditRecord = {
  id: "evt-1",
  occurredAt: AT,
  actor: { kind: "user", id: "user-1", label: "Ada" },
  action: "member.invited",
  app: PLATFORM_APP,
  target: { kind: "invitation", id: "inv-1" },
  result: "success",
  source: "web",
  agent: null,
};

function setup() {
  const asked: AuditFeedQuery[] = [];
  const feed: AuditFeedPort = {
    async list(query) {
      asked.push(query);
      return { items: [RECORD], hasMore: true, nextCursor: "next" };
    },
  };
  const membership = createMemoryMembership([
    { workspaceId: "ws-a", userId: "viewer", role: "viewer" },
  ]);
  const activity = createActivityUseCases({ membership, feed, limits: LIMITS });
  const ctx = (workspaceId: string, userId: string) =>
    buildCallContext({ workspaceId, actor: userActor(userId) });
  return { activity, asked, ctx };
}

describe("listActivity", () => {
  test("a viewer reads the workspace's page, each item stamped with when it happened", async () => {
    const { activity, asked, ctx } = setup();

    const page = await activity.listActivity(ctx("ws-a", "viewer"), { cursor: "c1", limit: 10 });

    expect(asked).toEqual([{ workspaceId: "ws-a", cursor: "c1", limit: 10 }]);
    const { occurredAt: _, ...rest } = RECORD;
    expect(page).toEqual({ items: [{ ...rest, at: AT }], hasMore: true, nextCursor: "next" });
  });

  test("a caller outside the workspace gets not found and the feed is never read", async () => {
    const { activity, asked, ctx } = setup();

    const attempt = activity.listActivity(ctx("ws-a", "outsider"), {});

    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    expect(asked).toEqual([]);
  });

  test("no limit takes the default page size, and a larger one is capped", async () => {
    const { activity, asked, ctx } = setup();

    await activity.listActivity(ctx("ws-a", "viewer"), {});
    await activity.listActivity(ctx("ws-a", "viewer"), { limit: 5000 });

    expect(asked.map((query) => query.limit)).toEqual([25, 100]);
  });
});
