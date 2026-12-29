import { describe, expect, test } from "bun:test";
import type { NotifyInput } from "@khizana/host-sdk";
import type { CallContext } from "../../shared/call-context";
import { createNotifyReminderNotifier } from "./notify-reminder-notifier";

const SETTING = {
  workspaceId: "ws-1",
  userId: "u-1",
  app: "practice",
  key: "daily",
  enabled: true,
  timeOfDay: "09:00",
  nextFireAt: null,
};
const catalog = {
  declaredFor: async () => [
    { app: "practice", key: "daily", label: "Daily session", defaultTimeOfDay: "09:00" },
  ],
};

describe("notify reminder notifier", () => {
  test("sends to the member, as that member, with a per-day key", async () => {
    const calls: { ctx: CallContext; app: string; input: NotifyInput }[] = [];
    const notifier = createNotifyReminderNotifier({
      send: async (ctx, app, input) => {
        calls.push({ ctx, app, input });
        return { notified: 1 };
      },
      catalog,
      requestId: () => "req-1",
      now: () => new Date("2026-11-08T06:00:00Z"),
    });
    await notifier.notify(SETTING);
    const [call] = calls;
    expect(call?.app).toBe("practice");
    expect(call?.ctx.workspaceId).toBe("ws-1");
    expect(call?.ctx.actor.userId).toBe("u-1");
    expect(call?.input.to).toEqual({ kind: "users", userIds: ["u-1"] });
    expect(call?.input.key).toBe("reminder:daily:2026-11-08");
    expect(call?.input.title).toBe("Daily session");
  });

  test("a reminder its app no longer declares sends nothing", async () => {
    let sent = 0;
    const notifier = createNotifyReminderNotifier({
      send: async () => {
        sent += 1;
        return { notified: 1 };
      },
      catalog: { declaredFor: async () => [] },
      requestId: () => "req-1",
      now: () => new Date(),
    });
    await notifier.notify(SETTING);
    expect(sent).toBe(0);
  });
});
