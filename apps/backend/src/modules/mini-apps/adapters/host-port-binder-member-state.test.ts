import { describe, expect, test } from "bun:test";
import { createGrantView, PermissionNotGrantedError } from "@khizana/host-sdk";
import type { ReviewState } from "../../review-scheduling/application/review-use-cases";
import { buildCallContext } from "../../shared/testing/call-context";
import { memberStateBuilders } from "./host-port-binder";

const ctx = buildCallContext({ workspaceId: "ws-1" });
const STATE: ReviewState = {
  itemKind: "reply",
  itemId: "r1",
  dueAt: new Date("2026-11-09T00:00:00Z"),
  reps: 1,
  lapses: 0,
  lastGrade: "good",
};

function setup() {
  const calls: string[] = [];
  const builders = memberStateBuilders({
    records: {
      get: async (_c, app, scope, collection, id) => {
        calls.push(`records.get:${app}:${scope}:${collection}:${id}`);
        return null;
      },
      put: async (_c, app, input) => {
        calls.push(`records.put:${app}:${input.scope}:${input.id}`);
        return { ...input, version: 1, updatedAt: new Date() };
      },
      remove: async (_c, app, scope, collection, id) => {
        calls.push(`records.remove:${app}:${scope}:${collection}:${id}`);
        return true;
      },
      list: async (_c, app, scope, collection) => {
        calls.push(`records.list:${app}:${scope}:${collection}`);
        return { records: [], next: null };
      },
    },
    aiJudge: {
      judgeText: async (_c, app, input) => {
        calls.push(`judge:${app}:${input.rubricId}`);
        return { verdicts: [], coaching: "ok" };
      },
    },
    reminders: {
      satisfy: async (c, app, key) => void calls.push(`satisfy:${c.workspaceId}:${app}:${key}`),
    },
    reviews: {
      record: async (_c, app, item, grade) => {
        calls.push(`record:${app}:${item.itemId}:${grade}`);
        return STATE;
      },
      due: async (_c, app, limit) => {
        calls.push(`due:${app}:${limit}`);
        return [STATE];
      },
      forget: async (_c, app, item) => void calls.push(`forget:${app}:${item.itemId}`),
      reset: async (_c, app) => {
        calls.push(`reset:${app}`);
        return 3;
      },
    },
  });
  return { calls, builders };
}

const granted = createGrantView(["reminders.write", "review.write", "ai.judge", "records.write"]);

describe("member-state ports", () => {
  test("a granted app reaches reminders and review scheduling under its own id", async () => {
    const { calls, builders } = setup();
    const scope = { ctx, app: "practice", grants: granted };
    await builders["reminders.write"](scope).satisfy("daily");
    const review = builders["review.write"](scope);
    await review.record({ itemKind: "reply", itemId: "r1" }, "good");
    await review.due(5);
    await review.forget({ itemKind: "reply", itemId: "r1" });
    expect(await review.reset()).toBe(3);
    expect(
      await builders["ai.judge"](scope).judge({ rubric: "reply_structure", text: "hi" }),
    ).toEqual({
      verdicts: [],
      coaching: "ok",
    });
    expect(calls).toEqual([
      "satisfy:ws-1:practice:daily",
      "record:practice:r1:good",
      "due:practice:5",
      "forget:practice:r1",
      "reset:practice",
      "judge:practice:reply_structure",
    ]);
  });

  test("the records port acts under the app's own id and only while granted", async () => {
    const { calls, builders } = setup();
    const records = builders["records.write"]({ ctx, app: "practice", grants: granted });
    await records.put({ scope: "member", collection: "attempts", id: "a1", data: { n: 1 } });
    await records.get("member", "attempts", "a1");
    expect(await records.delete("member", "attempts", "a1")).toBe(true);
    await records.list("workspace", "calls");
    expect(calls).toEqual([
      "records.put:practice:member:a1",
      "records.get:practice:member:attempts:a1",
      "records.remove:practice:member:attempts:a1",
      "records.list:practice:workspace:calls",
    ]);
    const revoked = builders["records.write"]({
      ctx,
      app: "practice",
      grants: createGrantView([]),
    });
    await expect(revoked.get("member", "attempts", "a1")).rejects.toBeInstanceOf(
      PermissionNotGrantedError,
    );
  });

  test("a port acts only while its grant holds", async () => {
    const { builders } = setup();
    const revoked = createGrantView([]);
    const review = builders["review.write"]({ ctx, app: "practice", grants: revoked });
    await expect(review.due()).rejects.toBeInstanceOf(PermissionNotGrantedError);
    const reminders = builders["reminders.write"]({ ctx, app: "practice", grants: revoked });
    await expect(reminders.satisfy("daily")).rejects.toBeInstanceOf(PermissionNotGrantedError);
    const judge = builders["ai.judge"]({ ctx, app: "practice", grants: revoked });
    await expect(judge.judge({ rubric: "r", text: "t" })).rejects.toBeInstanceOf(
      PermissionNotGrantedError,
    );
  });
});
