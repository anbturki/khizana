import { describe, expect, test } from "bun:test";
import type { KeysetCursor } from "@anbase/db";
import type {
  InboxQuery,
  NewNotification,
  NotificationInbox,
  NotificationRow,
  NotificationSettings,
} from "./notification-store";

export interface SeededParties {
  readonly a: string;
  readonly b: string;
  readonly alice: string;
  readonly bob: string;
}

export interface NotificationStoreHarness {
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
  readonly decodeCursor: (raw: string) => KeysetCursor<string> | null;
  /** Two workspaces and two users the store's references accept. */
  seed(): Promise<SeededParties>;
}

export type WithNotificationStore = (
  work: (harness: NotificationStoreHarness) => Promise<void>,
) => Promise<void>;

const APP = "fixture";
const OTHER_APP = "other";
const START = Date.parse("2026-09-28T10:00:00.000Z");
const MINUTE_MS = 60_000;
const PAGE_SIZE = 3;
const PAGED_ROWS = 7;
const NOT_A_STORED_ID = "not-an-id";

function at(minutes: number): Date {
  return new Date(START + minutes * MINUTE_MS);
}

function note(
  workspaceId: string,
  recipientUserId: string,
  overrides: Partial<NewNotification> = {},
): NewNotification {
  return {
    workspaceId,
    recipientUserId,
    app: APP,
    category: "general",
    title: "Title",
    body: "Body",
    subject: null,
    key: null,
    createdAt: at(0),
    readAt: null,
    ...overrides,
  };
}

function inboxOf(
  workspaceId: string,
  recipientUserId: string,
  overrides: Partial<InboxQuery> = {},
): InboxQuery {
  return {
    workspaceId,
    recipientUserId,
    apps: [APP, OTHER_APP],
    unreadOnly: false,
    cursor: null,
    limit: PAGE_SIZE * PAGED_ROWS,
    ...overrides,
  };
}

function titles(rows: readonly NotificationRow[]): string[] {
  return rows.map((row) => row.title);
}

export function describeNotificationStoreContract(name: string, withStore: WithNotificationStore) {
  describe(`${name} notification store contract`, () => {
    describe("inbox writes", () => {
      test("insertMany returns the stored rows and find reads one back", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, alice } = await seed();
          const subject = { kind: "probe", id: "p-1" };
          const [row, ...rest] = await inbox.insertMany([note(a, alice, { subject })]);

          expect(rest).toEqual([]);
          expect(row?.subject).toEqual(subject);
          expect(row?.createdAt).toEqual(at(0));
          expect(await inbox.find(a, alice, row?.id ?? "")).toEqual(row ?? null);
          expect(await inbox.insertMany([])).toEqual([]);
        });
      });

      test("a repeated key is collapsed per recipient and app; no key never collapses", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, alice, bob } = await seed();
          const keyed = { key: "digest" };
          expect(await inbox.insertMany([note(a, alice, keyed)])).toHaveLength(1);

          expect(await inbox.insertMany([note(a, alice, keyed)])).toEqual([]);
          expect(await inbox.insertMany([note(a, bob, keyed)])).toHaveLength(1);
          expect(
            await inbox.insertMany([note(a, alice, { ...keyed, app: OTHER_APP })]),
          ).toHaveLength(1);
          expect(await inbox.insertMany([note(a, alice), note(a, alice)])).toHaveLength(2);
        });
      });
    });

    describe("inbox reads", () => {
      test("find is scoped to the workspace and the recipient", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, b, alice, bob } = await seed();
          const [row] = await inbox.insertMany([note(a, alice)]);
          const id = row?.id ?? "";

          expect(await inbox.find(b, alice, id)).toBeNull();
          expect(await inbox.find(a, bob, id)).toBeNull();
          expect(await inbox.find(a, alice, NOT_A_STORED_ID)).toBeNull();
        });
      });

      test("lists newest first, and pages with a stable cursor", async () => {
        await withStore(async ({ inbox, seed, decodeCursor }) => {
          const { a, alice } = await seed();
          const rows = Array.from({ length: PAGED_ROWS }, (_, minute) =>
            note(a, alice, { title: `n-${minute}`, createdAt: at(minute) }),
          );
          await inbox.insertMany(rows);

          const seen: string[] = [];
          let cursor: KeysetCursor<string> | null = null;
          for (let page = 0; page < PAGED_ROWS; page += 1) {
            const result = await inbox.list(inboxOf(a, alice, { cursor, limit: PAGE_SIZE }));
            seen.push(...titles(result.items));
            if (result.nextCursor === null) break;
            cursor = decodeCursor(result.nextCursor);
          }

          expect(seen).toEqual(["n-6", "n-5", "n-4", "n-3", "n-2", "n-1", "n-0"]);
        });
      });

      test("filters by app and by unread, and matches nothing for no apps", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, alice } = await seed();
          await inbox.insertMany([
            note(a, alice, { title: "unread", createdAt: at(2) }),
            note(a, alice, { title: "read", createdAt: at(1), readAt: at(1) }),
            note(a, alice, { title: "other app", app: OTHER_APP }),
          ]);

          const ownApp = await inbox.list(inboxOf(a, alice, { apps: [APP] }));
          const unread = await inbox.list(inboxOf(a, alice, { apps: [APP], unreadOnly: true }));
          const none = await inbox.list(inboxOf(a, alice, { apps: [] }));

          expect(titles(ownApp.items)).toEqual(["unread", "read"]);
          expect(titles(unread.items)).toEqual(["unread"]);
          expect(none).toEqual({ items: [], hasMore: false, nextCursor: null });
        });
      });

      test("never lists another workspace's or another member's notifications", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, b, alice, bob } = await seed();
          await inbox.insertMany([
            note(a, bob, { title: "bob's" }),
            note(b, alice, { title: "b" }),
          ]);

          expect((await inbox.list(inboxOf(a, alice))).items).toEqual([]);
        });
      });
    });

    describe("mark read", () => {
      test("marks listed ids once, and only the recipient's own", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, b, alice, bob } = await seed();
          const [own, bobs] = await inbox.insertMany([note(a, alice), note(a, bob)]);
          const [elsewhere] = await inbox.insertMany([note(b, alice)]);
          const ids = [own?.id ?? "", bobs?.id ?? "", elsewhere?.id ?? "", NOT_A_STORED_ID];

          expect(await inbox.markRead(a, alice, { ids }, at(5))).toBe(1);
          expect(await inbox.markRead(a, alice, { ids }, at(6))).toBe(0);

          expect((await inbox.find(a, alice, own?.id ?? ""))?.readAt).toEqual(at(5));
          expect((await inbox.find(a, bob, bobs?.id ?? ""))?.readAt).toBeNull();
          expect((await inbox.find(b, alice, elsewhere?.id ?? ""))?.readAt).toBeNull();
        });
      });

      test("marks everything created before a time", async () => {
        await withStore(async ({ inbox, seed }) => {
          const { a, alice } = await seed();
          await inbox.insertMany([
            note(a, alice, { title: "old", createdAt: at(1) }),
            note(a, alice, { title: "new", createdAt: at(3) }),
          ]);

          expect(await inbox.markRead(a, alice, { before: at(2) }, at(4))).toBe(1);
          const unread = await inbox.list(inboxOf(a, alice, { unreadOnly: true }));
          expect(titles(unread.items)).toEqual(["new"]);
        });
      });
    });

    describe("settings", () => {
      test("stores a choice and replaces it on the next set", async () => {
        await withStore(async ({ settings, seed }) => {
          const { a, alice } = await seed();
          expect(await settings.listFor(a, alice)).toEqual([]);

          await settings.set(
            a,
            alice,
            { app: APP, category: "all", channel: "email", enabled: false },
            at(0),
          );
          await settings.set(
            a,
            alice,
            { app: APP, category: "all", channel: "email", enabled: true },
            at(1),
          );
          await settings.set(
            a,
            alice,
            { app: APP, category: "all", channel: "in_app", enabled: false },
            at(1),
          );

          const stored = await settings.listFor(a, alice);
          expect(stored).toHaveLength(2);
          expect(stored).toContainEqual({
            app: APP,
            category: "all",
            channel: "email",
            enabled: true,
          });
          expect(stored).toContainEqual({
            app: APP,
            category: "all",
            channel: "in_app",
            enabled: false,
          });
        });
      });

      test("forApp returns one app's choices for the listed members of one workspace", async () => {
        await withStore(async ({ settings, seed }) => {
          const { a, b, alice, bob } = await seed();
          const off = { category: "all", channel: "email", enabled: false } as const;
          await settings.set(a, alice, { app: APP, ...off }, at(0));
          await settings.set(a, alice, { app: OTHER_APP, ...off }, at(0));
          await settings.set(a, bob, { app: APP, ...off }, at(0));
          await settings.set(
            b,
            alice,
            { app: APP, category: "all", channel: "in_app", enabled: false },
            at(0),
          );

          expect(await settings.forApp(a, [alice], APP)).toEqual([{ userId: alice, ...off }]);
          expect(await settings.forApp(a, [], APP)).toEqual([]);
          expect(await settings.listFor(b, bob)).toEqual([]);
        });
      });
    });
  });
}
