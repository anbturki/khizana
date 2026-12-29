import { describe, expect, test } from "bun:test";
import {
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnprocessableError,
} from "@anbase/errors";
import type { NotifyInput } from "@khizana/host-sdk";
import { HOST_LIMITS, NOTIFY_RECIPIENT_KIND } from "@khizana/shared/host";
import { APPS, createNotifyHarness, USERS, WS } from "../testing/notify-harness";
import { NOTIFY_DELIVER } from "./delivery";

function toUsers(...userIds: string[]): NotifyInput {
  return {
    to: { kind: NOTIFY_RECIPIENT_KIND.users, userIds },
    title: "Your report is ready",
    body: "It covers last week.",
  };
}

describe("sendNotification", () => {
  test("adds one inbox row per recipient and queues one email run each, dispatched after commit", async () => {
    const h = createNotifyHarness();
    const result = await h.notify.sendNotification(
      h.ctx(WS.a, USERS.editor),
      APPS.shared,
      toUsers(USERS.owner, USERS.viewer),
    );

    expect(result).toEqual({ notified: 2 });
    const recipients = h.store.rows.map((row) => row.recipientUserId);
    expect(recipients.sort()).toEqual([USERS.owner, USERS.viewer].sort());
    expect(h.runs.queued).toHaveLength(2);
    expect(h.runs.dispatched).toHaveLength(2);
    const [run] = h.runs.queued;
    const notificationId = runInputId(run?.input);
    expect(h.store.rows.map((row) => row.id)).toContain(notificationId ?? "");
    expect(run?.handler).toBe(NOTIFY_DELIVER);
    expect(run?.triggerId).toBe(`${notificationId}:email`);
    expect(h.store.rows.map((row) => row.readAt)).toEqual([null, null]);
  });

  test("a user who is not a member is dropped and not counted", async () => {
    const h = createNotifyHarness();
    const result = await h.notify.sendNotification(
      h.ctx(WS.a, USERS.editor),
      APPS.shared,
      toUsers(USERS.owner, USERS.outsider, "u-stranger"),
    );

    expect(result).toEqual({ notified: 1 });
    expect(h.store.rows.map((row) => row.recipientUserId)).toEqual([USERS.owner]);
  });

  test("a member who may not open the app is dropped", async () => {
    const h = createNotifyHarness();
    const result = await h.notify.sendNotification(h.ctx(WS.a, USERS.owner), APPS.ownersOnly, {
      ...toUsers(),
      to: { kind: NOTIFY_RECIPIENT_KIND.members, minRole: "viewer" },
    });

    expect(result).toEqual({ notified: 1 });
    expect(h.store.rows.map((row) => row.recipientUserId)).toEqual([USERS.owner]);
  });

  test("members at or above a role are addressed", async () => {
    const h = createNotifyHarness();
    const result = await h.notify.sendNotification(h.ctx(WS.a, USERS.editor), APPS.shared, {
      ...toUsers(),
      to: { kind: NOTIFY_RECIPIENT_KIND.members, minRole: "editor" },
    });

    expect(result).toEqual({ notified: 3 });
    expect(h.store.rows.map((row) => row.recipientUserId)).not.toContain(USERS.viewer);
  });

  test("a viewer may not send", async () => {
    const h = createNotifyHarness();
    const attempt = h.notify.sendNotification(
      h.ctx(WS.a, USERS.viewer),
      APPS.shared,
      toUsers(USERS.owner),
    );
    await expect(attempt).rejects.toBeInstanceOf(ForbiddenError);
    expect(h.store.rows).toEqual([]);
  });

  test("another workspace, or an app the sender may not open, is not found", async () => {
    const h = createNotifyHarness();
    const otherWorkspace = () =>
      h.notify.sendNotification(h.ctx(WS.b, USERS.editor), APPS.shared, toUsers(USERS.outsider));
    const ownersOnly = () =>
      h.notify.sendNotification(h.ctx(WS.a, USERS.editor), APPS.ownersOnly, toUsers(USERS.owner));

    await expect(otherWorkspace()).rejects.toBeInstanceOf(NotFoundError);
    await expect(ownersOnly()).rejects.toBeInstanceOf(NotFoundError);
    expect(h.store.rows).toEqual([]);
  });

  test("email is on by default and a member who turned it off gets no email run", async () => {
    const h = createNotifyHarness();
    await h.notify.setSetting(h.ctx(WS.a, USERS.viewer), {
      app: APPS.shared,
      category: "all",
      channel: "email",
      enabled: false,
    });

    await h.notify.sendNotification(
      h.ctx(WS.a, USERS.editor),
      APPS.shared,
      toUsers(USERS.owner, USERS.viewer),
    );

    expect(h.store.rows).toHaveLength(2);
    const emailed = h.runs.queued.map((run) => runInputUser(run.input));
    expect(emailed).toEqual([USERS.owner]);
  });

  test("in-app off arrives already read; every channel off is not notified", async () => {
    const h = createNotifyHarness();
    const off = { app: APPS.shared, category: "all", enabled: false } as const;
    await h.notify.setSetting(h.ctx(WS.a, USERS.owner), { ...off, channel: "in_app" });
    await h.notify.setSetting(h.ctx(WS.a, USERS.viewer), { ...off, channel: "in_app" });
    await h.notify.setSetting(h.ctx(WS.a, USERS.viewer), { ...off, channel: "email" });

    const result = await h.notify.sendNotification(
      h.ctx(WS.a, USERS.editor),
      APPS.shared,
      toUsers(USERS.owner, USERS.viewer),
    );

    expect(result).toEqual({ notified: 1 });
    expect(h.store.rows[0]?.readAt).not.toBeNull();
    expect(h.runs.queued).toHaveLength(1);
  });

  test("switching one category off stops only that category, and the row keeps its category", async () => {
    const h = createNotifyHarness();
    const ctx = h.ctx(WS.a, USERS.editor);
    await h.notify.setSetting(h.ctx(WS.a, USERS.owner), {
      app: APPS.shared,
      category: "agent_activity",
      channel: "in_app",
      enabled: false,
    });

    await h.notify.sendNotification(ctx, APPS.shared, {
      ...toUsers(USERS.owner),
      category: "agent_activity",
    });
    await h.notify.sendNotification(ctx, APPS.shared, toUsers(USERS.owner));

    const rows = h.store.rows;
    expect(rows.map((row) => [row.category, row.readAt === null])).toEqual([
      ["agent_activity", false],
      ["general", true],
    ]);
  });

  test("a category's own choice beats the choice for every category of the app", async () => {
    const h = createNotifyHarness();
    const owner = h.ctx(WS.a, USERS.owner);
    await h.notify.setSetting(owner, {
      app: APPS.shared,
      category: "all",
      channel: "in_app",
      enabled: false,
    });
    await h.notify.setSetting(owner, {
      app: APPS.shared,
      category: "reminder",
      channel: "in_app",
      enabled: true,
    });

    const ctx = h.ctx(WS.a, USERS.editor);
    await h.notify.sendNotification(ctx, APPS.shared, {
      ...toUsers(USERS.owner),
      category: "reminder",
    });
    await h.notify.sendNotification(ctx, APPS.shared, toUsers(USERS.owner));

    expect(h.store.rows.map((row) => [row.category, row.readAt === null])).toEqual([
      ["reminder", true],
      ["general", false],
    ]);
  });

  test("a repeated key reaches nobody twice", async () => {
    const h = createNotifyHarness();
    const input = { ...toUsers(USERS.owner), key: "weekly" };
    const ctx = h.ctx(WS.a, USERS.editor);
    await h.notify.sendNotification(ctx, APPS.shared, input);

    expect(await h.notify.sendNotification(ctx, APPS.shared, input)).toEqual({ notified: 0 });
    expect(h.runs.queued).toHaveLength(1);
  });

  test("the per-app rate limit refuses the send over the limit", async () => {
    const h = createNotifyHarness({ perAppPerHour: 1 });
    const ctx = h.ctx(WS.a, USERS.editor);
    await h.notify.sendNotification(ctx, APPS.shared, toUsers(USERS.owner));

    const attempt = h.notify.sendNotification(ctx, APPS.shared, toUsers(USERS.owner));
    await expect(attempt).rejects.toBeInstanceOf(RateLimitedError);
  });

  test("a blank title, a long body or too many users is unprocessable", async () => {
    const h = createNotifyHarness();
    const ctx = h.ctx(WS.a, USERS.editor);
    const tooMany = Array.from(
      { length: HOST_LIMITS.notifyRecipientsPerSend + 1 },
      (_, i) => `u-${i}`,
    );
    const inputs: NotifyInput[] = [
      { ...toUsers(USERS.owner), title: "   " },
      { ...toUsers(USERS.owner), body: "x".repeat(HOST_LIMITS.notifyBodyChars + 1) },
      toUsers(...tooMany),
    ];

    for (const input of inputs) {
      await expect(h.notify.sendNotification(ctx, APPS.shared, input)).rejects.toBeInstanceOf(
        UnprocessableError,
      );
    }
    expect(h.store.rows).toEqual([]);
  });

  test("a failed dispatch leaves the send committed for the tick to pick up", async () => {
    const h = createNotifyHarness();
    h.runs.failDispatch();
    const result = await h.notify.sendNotification(
      h.ctx(WS.a, USERS.editor),
      APPS.shared,
      toUsers(USERS.owner),
    );

    expect(result).toEqual({ notified: 1 });
    expect(h.runs.queued).toHaveLength(1);
    expect(h.runs.dispatched).toEqual([]);
  });
});

function runInputId(input: unknown): string | undefined {
  return fieldOf(input, "notificationId");
}

function runInputUser(input: unknown): string | undefined {
  return fieldOf(input, "recipientUserId");
}

function fieldOf(input: unknown, field: string): string | undefined {
  if (typeof input !== "object" || input === null || !(field in input)) return undefined;
  const value: unknown = Reflect.get(input, field);
  return typeof value === "string" ? value : undefined;
}
