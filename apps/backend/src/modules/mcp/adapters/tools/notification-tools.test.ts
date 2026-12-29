import { describe, expect, mock, test } from "bun:test";
import type { ResolvedRef } from "@khizana/host-sdk";
import { formatRef, HOST_LIMITS, type ResourceRef, VIEWER_STATES } from "@khizana/shared/host";
import type { NotificationView, NotifyUseCases } from "../../../notify/core/use-case-types";
import { MASKED_TOOL_ERROR } from "../../core/gateway";
import { MCP_CALL_OUTCOMES } from "../../core/server-port";
import { errorMessageOf, outputOf, toolGateway } from "../../testing/tool-gateway";
import { createNotificationTools, NOTIFICATION_TOOL_NAMES } from "./notification-tools";

const limits = HOST_LIMITS;
const CREATED = new Date("2026-09-27T10:00:00Z");
const NEXT_CURSOR = "cursor-2";

const visibleRef: ResourceRef = { app: "fixture", kind: "probe", id: "granted-1" };
const hiddenRef: ResourceRef = { app: "fixture", kind: "probe", id: "secret-1" };

const visible: ResolvedRef = {
  ref: visibleRef,
  uri: formatRef(visibleRef),
  state: VIEWER_STATES.available,
  card: { title: "Granted probe", href: "/apps/fixture/probes/granted-1" },
};
const hidden: ResolvedRef = {
  ref: hiddenRef,
  uri: formatRef(hiddenRef),
  state: VIEWER_STATES.unavailable,
  card: null,
};

function notification(id: string, subject: ResolvedRef | null): NotificationView {
  return {
    id,
    app: "fixture",
    title: `Title ${id}`,
    body: "Body",
    subject,
    createdAt: CREATED,
    readAt: null,
  };
}

function fakeNotify() {
  return {
    listNotifications: mock<NotifyUseCases["listNotifications"]>(async () => ({
      items: [notification("n-1", visible), notification("n-2", hidden), notification("n-3", null)],
      hasMore: true,
      nextCursor: NEXT_CURSOR,
    })),
    markRead: mock<NotifyUseCases["markRead"]>(async () => ({ updated: 2 })),
    listSettings: mock<NotifyUseCases["listSettings"]>(async () => [
      { app: "fixture", category: "all", channel: "in_app", enabled: true },
      { app: "fixture", category: "all", channel: "email", enabled: false },
    ]),
    setSetting: mock<NotifyUseCases["setSetting"]>(async (_ctx, setting) => setting),
  } satisfies Pick<
    NotifyUseCases,
    "listNotifications" | "markRead" | "listSettings" | "setSetting"
  >;
}

function gatewayFor(notify = fakeNotify(), role: "owner" | "editor" | "viewer" = "editor") {
  return toolGateway(createNotificationTools({ notify, limits }), { role });
}

describe("platform_list_notifications", () => {
  test("returns one page with dates as ISO strings and subjects as the caller may see them", async () => {
    const notify = fakeNotify();
    const gateway = gatewayFor(notify);
    const outcome = await gateway.call(NOTIFICATION_TOOL_NAMES.list, { limit: 3 });
    const output = outputOf(outcome);

    expect(notify.listNotifications.mock.calls[0]?.[1]).toEqual({ unreadOnly: false, limit: 3 });
    expect(output).toMatchObject({ hasMore: true, nextCursor: NEXT_CURSOR });
    expect(output.items).toEqual([
      expect.objectContaining({
        id: "n-1",
        createdAt: CREATED.toISOString(),
        readAt: null,
        subject: { uri: visible.uri, state: "available", title: "Granted probe", subtitle: null },
      }),
      expect.objectContaining({
        id: "n-2",
        subject: { uri: hidden.uri, state: "unavailable", title: null, subtitle: null },
      }),
      expect.objectContaining({ id: "n-3", subject: null }),
    ]);
    const links = outcome.kind === MCP_CALL_OUTCOMES.result ? outcome.links : [];
    expect(links.map((link) => link.uri)).toEqual([visible.uri, hidden.uri]);
  });

  test("a page larger than the maximum is refused before the use case", async () => {
    const notify = fakeNotify();
    const limit = limits.notificationsMaxPageSize + 1;
    const message = errorMessageOf(
      await gatewayFor(notify).call(NOTIFICATION_TOOL_NAMES.list, { limit }),
    );
    expect(message).toContain("limit");
    expect(notify.listNotifications).not.toHaveBeenCalled();
  });

  test("an internal failure is masked", async () => {
    const notify = fakeNotify();
    notify.listNotifications.mockImplementation(async () => {
      throw new Error("relation notification does not exist");
    });
    const message = errorMessageOf(await gatewayFor(notify).call(NOTIFICATION_TOOL_NAMES.list, {}));
    expect(message).toBe(MASKED_TOOL_ERROR);
  });
});

describe("platform_mark_notifications_read", () => {
  test("ids mark those notifications", async () => {
    const notify = fakeNotify();
    const output = outputOf(
      await gatewayFor(notify).call(NOTIFICATION_TOOL_NAMES.markRead, { ids: ["n-1", "n-2"] }),
    );
    expect(output).toEqual({ updated: 2 });
    expect(notify.markRead.mock.calls[0]?.[1]).toEqual({ ids: ["n-1", "n-2"] });
  });

  test("before marks everything older than that time", async () => {
    const notify = fakeNotify();
    const before = "2026-09-28T08:00:00+08:00";
    await gatewayFor(notify).call(NOTIFICATION_TOOL_NAMES.markRead, { before });
    expect(notify.markRead.mock.calls[0]?.[1]).toEqual({ before: new Date(before) });
  });

  test("both or neither is refused", async () => {
    const notify = fakeNotify();
    const gateway = gatewayFor(notify);
    const both = { ids: ["n-1"], before: "2026-09-28T00:00:00Z" };
    expect(errorMessageOf(await gateway.call(NOTIFICATION_TOOL_NAMES.markRead, both))).toContain(
      "either ids or before",
    );
    expect(errorMessageOf(await gateway.call(NOTIFICATION_TOOL_NAMES.markRead, {}))).toContain(
      "either ids or before",
    );
    expect(notify.markRead).not.toHaveBeenCalled();
  });
});

describe("notification settings", () => {
  test("list returns every app and channel", async () => {
    const output = outputOf(await gatewayFor().call(NOTIFICATION_TOOL_NAMES.listSettings, {}));
    expect(output.items).toHaveLength(2);
  });

  test("set passes the setting through; an unknown channel is refused", async () => {
    const notify = fakeNotify();
    const gateway = gatewayFor(notify);
    const setting = { app: "fixture", category: "all", channel: "email", enabled: false };
    expect(outputOf(await gateway.call(NOTIFICATION_TOOL_NAMES.setSetting, setting))).toEqual(
      setting,
    );
    const sms = { ...setting, channel: "sms" };
    expect(errorMessageOf(await gateway.call(NOTIFICATION_TOOL_NAMES.setSetting, sms))).toContain(
      "channel",
    );
    expect(notify.setSetting).toHaveBeenCalledTimes(1);
  });

  test("a viewer reaches their own inbox and settings, as over HTTP", async () => {
    const notify = fakeNotify();
    const gateway = gatewayFor(notify, "viewer");
    const names = (await gateway.listed()).map((tool) => tool.name).sort();
    expect(names).toEqual(Object.values(NOTIFICATION_TOOL_NAMES).sort());
    expect(
      outputOf(await gateway.call(NOTIFICATION_TOOL_NAMES.markRead, { ids: ["n-1"] })),
    ).toEqual({ updated: 2 });
  });

  test("a read-only connection lists the reads only and cannot mark read", async () => {
    const notify = fakeNotify();
    const gateway = toolGateway(createNotificationTools({ notify, limits }), {
      role: "viewer",
      scopes: ["read"],
    });
    const names = (await gateway.listed()).map((tool) => tool.name).sort();
    expect(names).toEqual(
      [NOTIFICATION_TOOL_NAMES.list, NOTIFICATION_TOOL_NAMES.listSettings].sort(),
    );
    const outcome = await gateway.call(NOTIFICATION_TOOL_NAMES.markRead, { ids: ["n-1"] });
    expect(outcome.kind).toBe(MCP_CALL_OUTCOMES.unknownTool);
    expect(notify.markRead).not.toHaveBeenCalled();
  });
});
