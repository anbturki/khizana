import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import {
  NOTIFY_CHANNEL_DEFAULTS,
  type NotifyChannel,
  OUTBOUND_CHANNELS,
} from "@khizana/shared/host";
import { NOTIFICATION_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { APPS, createNotifyHarness, USERS, WS } from "../testing/notify-harness";

const EMAIL_OFF = { app: APPS.shared, category: "all", channel: "email", enabled: false } as const;
const EXPIRED_TTL_MS = -1;

function defaultFor(channel: NotifyChannel): boolean {
  return NOTIFY_CHANNEL_DEFAULTS[channel];
}

describe("notification settings", () => {
  test("every app the caller may open is listed on every channel, at its default", async () => {
    const h = createNotifyHarness();
    const viewer = await h.notify.listSettings(h.ctx(WS.a, USERS.viewer));
    const owner = await h.notify.listSettings(h.ctx(WS.a, USERS.owner));

    const everything = viewer.filter((setting) => setting.category === "all");
    expect(everything).toEqual([
      { app: APPS.shared, category: "all", channel: "in_app", enabled: true },
      { app: APPS.shared, category: "all", channel: "email", enabled: true },
      { app: APPS.shared, category: "all", channel: "telegram", enabled: false },
      { app: APPS.shared, category: "all", channel: "push", enabled: false },
    ]);
    const categories = new Set(viewer.map((setting) => setting.category));
    expect([...categories]).toEqual(["all", "general", "reminder", "agent_activity"]);
    expect(viewer.filter((setting) => setting.enabled !== defaultFor(setting.channel))).toEqual([]);
    expect(owner.map((setting) => setting.app)).toContain(APPS.ownersOnly);
  });

  test("a viewer changes their own setting, and the change writes one audit row", async () => {
    const h = createNotifyHarness();
    const ctx = h.ctx(WS.a, USERS.viewer);

    expect(await h.notify.setSetting(ctx, EMAIL_OFF)).toEqual(EMAIL_OFF);
    await h.notify.setSetting(ctx, EMAIL_OFF);

    const [event, ...rest] = h.audit.events;
    expect(rest).toEqual([]);
    expect(event?.action).toBe(NOTIFICATION_AUDIT_ACTIONS.settingChanged);
    expect(event?.actor.userId).toBe(USERS.viewer);
    expect(event?.workspaceId).toBe(WS.a);
    expect(event?.target).toEqual({ kind: "notification_setting", id: `${APPS.shared}/all/email` });
    expect(await h.notify.listSettings(ctx)).toContainEqual(EMAIL_OFF);
  });

  test("setting the default explicitly changes nothing and writes no row", async () => {
    const h = createNotifyHarness();
    await h.notify.setSetting(h.ctx(WS.a, USERS.viewer), { ...EMAIL_OFF, enabled: true });
    expect(h.audit.events).toEqual([]);
  });

  test("an app the caller may not open, or another workspace, is not found", async () => {
    const h = createNotifyHarness();
    const ownersOnly = () =>
      h.notify.setSetting(h.ctx(WS.a, USERS.viewer), { ...EMAIL_OFF, app: APPS.ownersOnly });
    const elsewhere = () => h.notify.setSetting(h.ctx(WS.b, USERS.viewer), EMAIL_OFF);

    await expect(ownersOnly()).rejects.toBeInstanceOf(NotFoundError);
    await expect(elsewhere()).rejects.toBeInstanceOf(NotFoundError);
    expect(h.audit.events).toEqual([]);
  });
});

describe("unsubscribe", () => {
  const claim = {
    workspaceId: WS.a,
    userId: USERS.viewer,
    app: APPS.shared,
    channel: "email",
  } as const;

  test("a valid token turns that app's email off and writes an audit row", async () => {
    const h = createNotifyHarness();
    await h.notify.unsubscribe({ token: h.tokens.issue(claim), requestId: "req-unsub" });

    expect(await h.notify.listSettings(h.ctx(WS.a, USERS.viewer))).toContainEqual(EMAIL_OFF);
    const [event] = h.audit.events;
    expect(event?.action).toBe(NOTIFICATION_AUDIT_ACTIONS.unsubscribed);
    expect(event?.actor).toMatchObject({ kind: "user", userId: USERS.viewer });
    expect(event?.source).toBe("web");
    expect(event?.requestId).toBe("req-unsub");
  });

  test("a link also turns off a category the member had switched on", async () => {
    const h = createNotifyHarness();
    const viewer = h.ctx(WS.a, USERS.viewer);
    await h.notify.setSetting(viewer, EMAIL_OFF);
    await h.notify.setSetting(viewer, {
      app: APPS.shared,
      category: "agent_activity",
      channel: "email",
      enabled: true,
    });

    await h.notify.unsubscribe({ token: h.tokens.issue(claim), requestId: "req-unsub" });

    expect(await h.notify.listSettings(viewer)).toContainEqual({
      app: APPS.shared,
      category: "agent_activity",
      channel: "email",
      enabled: false,
    });
  });

  test("a tampered, malformed or foreign token is not found and changes nothing", async () => {
    const h = createNotifyHarness();
    const other = createNotifyHarness();
    const token = h.tokens.issue(claim);
    const [payload, signature] = token.split(".");
    const forged = `${payload}x.${signature}`;

    for (const bad of [forged, "not-a-token", other.tokens.issue(claim)]) {
      const attempt = h.notify.unsubscribe({ token: bad, requestId: "req" });
      await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    }
    expect(await h.notify.listSettings(h.ctx(WS.a, USERS.viewer))).not.toContainEqual(EMAIL_OFF);
    expect(h.audit.events).toEqual([]);
  });

  test("an expired token is not found", async () => {
    const h = createNotifyHarness({ tokenTtlMs: EXPIRED_TTL_MS });
    const attempt = h.notify.unsubscribe({ token: h.tokens.issue(claim), requestId: "req" });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test.each(OUTBOUND_CHANNELS)("a %s link turns off that channel and no other", async (channel) => {
    const h = createNotifyHarness();
    const viewer = h.ctx(WS.a, USERS.viewer);
    for (const on of OUTBOUND_CHANNELS) {
      await h.notify.setSetting(viewer, {
        app: APPS.shared,
        category: "all",
        channel: on,
        enabled: true,
      });
    }
    const before = h.audit.events.length;

    const token = h.tokens.issue({ ...claim, channel });
    await h.notify.unsubscribe({ token, requestId: "req-unsub" });

    const settings = await h.notify.listSettings(viewer);
    for (const other of OUTBOUND_CHANNELS) {
      const enabled = other !== channel;
      expect(settings).toContainEqual({
        app: APPS.shared,
        category: "all",
        channel: other,
        enabled,
      });
    }
    expect(h.audit.events.slice(before).map((event) => event.target)).toEqual([
      { kind: "notification_setting", id: `${APPS.shared}/all/${channel}` },
    ]);
  });

  test.each(
    OUTBOUND_CHANNELS,
  )("previewing a %s link names the app and channel, and changes nothing", async (channel) => {
    const h = createNotifyHarness();
    const token = h.tokens.issue({ ...claim, channel });

    expect(await h.notify.previewUnsubscribe(token)).toEqual({ app: APPS.shared, channel });
    expect(h.audit.events).toEqual([]);
    expect(await h.notify.listSettings(h.ctx(WS.a, USERS.viewer))).not.toContainEqual(EMAIL_OFF);
  });

  test("previewing a tampered or expired link is not found", async () => {
    const h = createNotifyHarness();
    const expired = createNotifyHarness({ tokenTtlMs: EXPIRED_TTL_MS });
    const forged = `${h.tokens.issue(claim)}x`;

    await expect(h.notify.previewUnsubscribe(forged)).rejects.toBeInstanceOf(NotFoundError);
    const stale = expired.tokens.issue(claim);
    await expect(expired.notify.previewUnsubscribe(stale)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a member who has left is a quiet success with nothing stored", async () => {
    const h = createNotifyHarness();
    h.recipients.remove(WS.a, USERS.viewer);

    await h.notify.unsubscribe({ token: h.tokens.issue(claim), requestId: "req" });
    expect(h.audit.events).toEqual([]);
  });
});
