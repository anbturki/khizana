import { describe, expect, test } from "bun:test";
import { NotFoundError, UnprocessableError } from "@anbase/errors";
import { HOST_LIMITS, VIEWER_STATES } from "@khizana/shared/host";
import {
  APPS,
  createNotifyHarness,
  type NotifyHarness,
  USERS,
  WS,
} from "../testing/notify-harness";
import type { NewNotification } from "./notification-store";

const CREATED = new Date("2026-09-28T09:00:00.000Z");
const MINUTE_MS = 60_000;

function note(overrides: Partial<NewNotification> = {}): NewNotification {
  return {
    workspaceId: WS.a,
    recipientUserId: USERS.viewer,
    app: APPS.shared,
    category: "general",
    title: "Title",
    body: "Body",
    subject: null,
    key: null,
    createdAt: CREATED,
    readAt: null,
    ...overrides,
  };
}

async function seed(h: NotifyHarness, rows: readonly NewNotification[]) {
  return h.store.inbox.insertMany(rows);
}

describe("listNotifications", () => {
  test("lists the caller's own notifications with each subject resolved live", async () => {
    const h = createNotifyHarness();
    await seed(h, [
      note({ title: "granted", subject: { kind: "probe", id: "granted-1" } }),
      note({ title: "hidden", subject: { kind: "probe", id: "secret-1" } }),
      note({ title: "someone else's", recipientUserId: USERS.owner }),
    ]);

    const page = await h.notify.listNotifications(h.ctx(WS.a, USERS.viewer), { unreadOnly: false });

    const states = page.items.map((item) => [
      item.title,
      item.subject?.state,
      item.subject?.card?.title,
    ]);
    expect(states).toContainEqual(["granted", VIEWER_STATES.available, "Live granted-1"]);
    expect(states).toContainEqual(["hidden", VIEWER_STATES.unavailable, undefined]);
    expect(page.items).toHaveLength(2);
  });

  test("hides notifications from an app the caller may no longer open", async () => {
    const h = createNotifyHarness();
    await seed(h, [note({ title: "vault", app: APPS.ownersOnly }), note({ title: "shared" })]);

    const page = await h.notify.listNotifications(h.ctx(WS.a, USERS.viewer), { unreadOnly: false });
    expect(page.items.map((item) => item.title)).toEqual(["shared"]);
  });

  test("pages newest first with a bounded page size", async () => {
    const h = createNotifyHarness();
    const rows = Array.from({ length: 5 }, (_, minute) =>
      note({ title: `n-${minute}`, createdAt: new Date(CREATED.getTime() + minute * MINUTE_MS) }),
    );
    await seed(h, rows);
    const ctx = h.ctx(WS.a, USERS.viewer);

    const first = await h.notify.listNotifications(ctx, { unreadOnly: false, limit: 2 });
    const second = await h.notify.listNotifications(ctx, {
      unreadOnly: false,
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });
    const huge = await h.notify.listNotifications(ctx, { unreadOnly: false, limit: 10_000 });

    expect(first.items.map((item) => item.title)).toEqual(["n-4", "n-3"]);
    expect(second.items.map((item) => item.title)).toEqual(["n-2", "n-1"]);
    expect(huge.items.length).toBeLessThanOrEqual(HOST_LIMITS.notificationsMaxPageSize);
  });

  test("a workspace the caller no longer belongs to is not found, even with rows left in it", async () => {
    const h = createNotifyHarness();
    await seed(h, [note({ workspaceId: WS.b, title: "left behind" })]);

    const attempt = h.notify.listNotifications(h.ctx(WS.b, USERS.viewer), { unreadOnly: false });
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("markRead", () => {
  test("marks only the caller's own notifications", async () => {
    const h = createNotifyHarness();
    const [own, other] = await seed(h, [note(), note({ recipientUserId: USERS.owner })]);
    const ids = [own?.id ?? "", other?.id ?? ""];

    const result = await h.notify.markRead(h.ctx(WS.a, USERS.viewer), { ids });

    expect(result).toEqual({ updated: 1 });
    const unread = await h.notify.listNotifications(h.ctx(WS.a, USERS.owner), { unreadOnly: true });
    expect(unread.items).toHaveLength(1);
  });

  test("too many ids is unprocessable, and another workspace is not found", async () => {
    const h = createNotifyHarness();
    const ids = Array.from(
      { length: HOST_LIMITS.notificationsMaxPageSize + 1 },
      (_, i) => `n-${i}`,
    );

    const tooMany = () => h.notify.markRead(h.ctx(WS.a, USERS.viewer), { ids });
    const elsewhere = () => h.notify.markRead(h.ctx(WS.b, USERS.viewer), { before: CREATED });

    await expect(tooMany()).rejects.toBeInstanceOf(UnprocessableError);
    await expect(elsewhere()).rejects.toBeInstanceOf(NotFoundError);
  });
});
