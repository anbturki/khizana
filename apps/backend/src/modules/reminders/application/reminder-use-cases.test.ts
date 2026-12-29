import { describe, expect, test } from "bun:test";
import { AppError, NotFoundError, UnauthenticatedError, UnprocessableError } from "@anbase/errors";
import { REMINDER_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { createReminderHarness, DAILY, WORKSPACE } from "../testing/reminder-harness";

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("reminder use cases", () => {
  test("a declared reminder starts off at the app's default time", async () => {
    const h = createReminderHarness();
    expect(await h.useCases.list(h.ctx())).toEqual([
      { ...DAILY, enabled: false, timeOfDay: "09:00", nextFireAt: null },
    ]);
  });

  test("turning one on schedules the next fire in the member's zone and audits it", async () => {
    const h = createReminderHarness();
    await h.useCases.setTimeZone(h.ctx(), "Asia/Riyadh");
    const updated = await h.useCases.update(h.ctx(), "practice", "daily", { enabled: true });
    expect(updated.nextFireAt?.toISOString()).toBe("2026-11-08T06:00:00.000Z");
    const actions = h.audit.events.map((row) => row.action);
    expect(actions).toContain(REMINDER_AUDIT_ACTIONS.updated);
  });

  test("a change of time moves the next fire; an identical update changes nothing", async () => {
    const h = createReminderHarness();
    await h.useCases.update(h.ctx(), "practice", "daily", { enabled: true, timeOfDay: "10:30" });
    const rowsBefore = h.audit.events.length;
    const same = await h.useCases.update(h.ctx(), "practice", "daily", {
      enabled: true,
      timeOfDay: "10:30",
    });
    expect(same.nextFireAt?.toISOString()).toBe("2026-11-08T10:30:00.000Z");
    expect(h.audit.events.length).toBe(rowsBefore);
  });

  test("turning one off clears the next fire", async () => {
    const h = createReminderHarness();
    await h.useCases.update(h.ctx(), "practice", "daily", { enabled: true });
    const off = await h.useCases.update(h.ctx(), "practice", "daily", { enabled: false });
    expect(off.nextFireAt).toBeNull();
  });

  test("a malformed time is refused", async () => {
    const h = createReminderHarness();
    expect(
      await rejection(h.useCases.update(h.ctx(), "practice", "daily", { timeOfDay: "9am" })),
    ).toBeInstanceOf(UnprocessableError);
  });

  test("an undeclared reminder, or one of an app the member cannot reach, is not found", async () => {
    const h = createReminderHarness([DAILY], []);
    expect(
      await rejection(h.useCases.update(h.ctx(), "practice", "daily", { enabled: true })),
    ).toBeInstanceOf(NotFoundError);
    const open = createReminderHarness();
    expect(
      await rejection(open.useCases.update(open.ctx(), "practice", "nope", { enabled: true })),
    ).toBeInstanceOf(NotFoundError);
  });

  test("an actor with no member behind it manages nothing", async () => {
    const h = createReminderHarness();
    const agent = h.ctx("agent-1", {
      actor: { kind: "mcp_client", id: "tok", userId: null, label: "agent" },
    });
    expect(await rejection(h.useCases.list(agent))).toBeInstanceOf(UnauthenticatedError);
  });

  test("a time zone change recomputes enabled reminders and refuses an unknown zone", async () => {
    const h = createReminderHarness();
    await h.useCases.update(h.ctx(), "practice", "daily", { enabled: true });
    await h.useCases.setTimeZone(h.ctx(), "America/New_York");
    const [row] = await h.useCases.list(h.ctx());
    expect(row?.nextFireAt?.toISOString()).toBe("2026-11-08T14:00:00.000Z");
    expect(await rejection(h.useCases.setTimeZone(h.ctx(), "Mars/Base"))).toBeInstanceOf(
      UnprocessableError,
    );
  });

  test("satisfy marks the member's local day once and audits only the first call", async () => {
    const h = createReminderHarness();
    await h.useCases.setTimeZone(h.ctx(), "Asia/Riyadh");
    await h.useCases.satisfy(h.ctx(), "practice", "daily");
    await h.useCases.satisfy(h.ctx(), "practice", "daily");
    const key = { workspaceId: WORKSPACE, userId: "user-alice", app: "practice", key: "daily" };
    expect(await h.store.isSatisfied(key, "2026-11-08")).toBe(true);
    const satisfied = h.audit.events.filter(
      (row) => row.action === REMINDER_AUDIT_ACTIONS.satisfied,
    );
    expect(satisfied).toHaveLength(1);
  });
});
