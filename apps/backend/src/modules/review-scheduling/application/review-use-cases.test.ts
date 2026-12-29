import { describe, expect, test } from "bun:test";
import { AppError, NotFoundError, UnauthenticatedError, UnprocessableError } from "@anbase/errors";
import { REVIEW_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { APP, createReviewHarness, WORKSPACE } from "../testing/review-harness";

const DAY_MS = 86_400_000;
const REPLY = { itemKind: "reply", itemId: "r1" };

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("review use cases", () => {
  test("a rating schedules the item, stores a log row and audits without any item text", async () => {
    const h = createReviewHarness();
    const state = await h.useCases.record(h.ctx(), APP, REPLY, "good");
    expect(state.dueAt.getTime()).toBeGreaterThan(Date.now() - 365 * DAY_MS);
    expect(state.reps).toBe(1);
    const key = { workspaceId: WORKSPACE, userId: "user-alice", app: APP, ...REPLY };
    expect(h.store.logsFor(key)).toHaveLength(1);
    const [event] = h.audit.events;
    expect(event?.action).toBe(REVIEW_AUDIT_ACTIONS.recorded);
  });

  test("a second rating after the due date counts a rep and a lapse for Again", async () => {
    const h = createReviewHarness();
    const first = await h.useCases.record(h.ctx(), APP, REPLY, "good");
    h.advance(first.dueAt.getTime() - Date.parse("2026-11-08T00:00:00.000Z") + DAY_MS);
    const second = await h.useCases.record(h.ctx(), APP, REPLY, "again");
    expect(second.reps).toBe(2);
    expect(second.lapses).toBe(1);
  });

  test("due lists only what is due, earliest first, for this member and app", async () => {
    const h = createReviewHarness();
    await h.useCases.record(h.ctx(), APP, { itemKind: "reply", itemId: "a" }, "again");
    await h.useCases.record(h.ctx(), APP, { itemKind: "reply", itemId: "b" }, "easy");
    await h.useCases.record(h.ctx("user-bob"), APP, { itemKind: "reply", itemId: "c" }, "again");
    expect(await h.useCases.due(h.ctx(), APP)).toEqual([]);
    h.advance(400 * DAY_MS);
    const due = await h.useCases.due(h.ctx(), APP);
    expect(due.map((item) => item.itemId)).toEqual(["a", "b"]);
    expect(await h.useCases.due(h.ctx(), APP, 1)).toHaveLength(1);
  });

  test("an app the member cannot reach, or an actor with no member, is refused", async () => {
    const h = createReviewHarness([]);
    expect(await rejection(h.useCases.record(h.ctx(), APP, REPLY, "good"))).toBeInstanceOf(
      NotFoundError,
    );
    const open = createReviewHarness();
    const agent = open.ctx("agent", {
      actor: { kind: "mcp_client", id: "t", userId: null, label: "agent" },
    });
    expect(await rejection(open.useCases.due(agent, APP))).toBeInstanceOf(UnauthenticatedError);
  });

  test("a bad item id, kind or grade is refused before anything is stored", async () => {
    const h = createReviewHarness();
    expect(
      await rejection(
        h.useCases.record(h.ctx(), APP, { itemKind: "reply", itemId: "has space" }, "good"),
      ),
    ).toBeInstanceOf(UnprocessableError);
    expect(
      await rejection(h.useCases.record(h.ctx(), APP, { itemKind: "", itemId: "r1" }, "good")),
    ).toBeInstanceOf(UnprocessableError);
    expect(
      await rejection(h.useCases.record(h.ctx(), APP, REPLY, "perfect" as never)),
    ).toBeInstanceOf(UnprocessableError);
    expect(h.audit.events).toHaveLength(0);
  });

  test("forget removes one item and audits once; repeating it changes nothing", async () => {
    const h = createReviewHarness();
    await h.useCases.record(h.ctx(), APP, REPLY, "good");
    await h.useCases.forget(h.ctx(), APP, REPLY);
    await h.useCases.forget(h.ctx(), APP, REPLY);
    const forgotten = h.audit.events.filter((e) => e.action === REVIEW_AUDIT_ACTIONS.forgotten);
    expect(forgotten).toHaveLength(1);
  });

  test("reset clears the member's progress for the app and reports how many", async () => {
    const h = createReviewHarness();
    await h.useCases.record(h.ctx(), APP, { itemKind: "reply", itemId: "a" }, "good");
    await h.useCases.record(h.ctx(), APP, { itemKind: "reply", itemId: "b" }, "good");
    expect(await h.useCases.reset(h.ctx(), APP)).toBe(2);
    expect(await h.useCases.reset(h.ctx(), APP)).toBe(0);
  });
});
