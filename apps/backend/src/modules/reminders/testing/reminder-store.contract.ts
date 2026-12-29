import { describe, expect, test } from "bun:test";
import type {
  ReminderKey,
  ReminderRepository,
  ReminderSetting,
} from "../application/reminder-store";

export interface ReminderStoreHarness {
  readonly reminders: ReminderRepository;
  /** A fresh workspace with two members the adapter may write for. */
  members(): Promise<{
    readonly workspaceId: string;
    readonly alice: string;
    readonly bob: string;
  }>;
}

export type WithReminderStore = (
  work: (harness: ReminderStoreHarness) => Promise<void>,
) => Promise<void>;

const AT = new Date("2026-11-08T10:00:00.000Z");
const HOUR_MS = 3_600_000;

function settingFor(
  workspaceId: string,
  userId: string,
  overrides: Partial<ReminderSetting> = {},
): ReminderSetting {
  return {
    workspaceId,
    userId,
    app: "practice",
    key: "daily",
    enabled: true,
    timeOfDay: "09:00",
    nextFireAt: new Date(AT.getTime() + HOUR_MS),
    ...overrides,
  };
}

function keyOf(setting: ReminderKey): ReminderKey {
  return {
    workspaceId: setting.workspaceId,
    userId: setting.userId,
    app: setting.app,
    key: setting.key,
  };
}

export function describeReminderStoreContract(name: string, withStore: WithReminderStore) {
  describe(`${name} reminder store contract`, () => {
    test("a member with no time zone reads null, then the saved one", async () => {
      await withStore(async ({ reminders, members }) => {
        const { alice, bob } = await members();
        expect(await reminders.timeZoneOf(alice)).toBeNull();
        await reminders.setTimeZone(alice, "Asia/Riyadh");
        await reminders.setTimeZone(alice, "Europe/Berlin");
        expect(await reminders.timeZoneOf(alice)).toBe("Europe/Berlin");
        expect(await reminders.timeZoneOf(bob)).toBeNull();
      });
    });

    test("save inserts, then replaces, and find reads it back", async () => {
      await withStore(async ({ reminders, members }) => {
        const { workspaceId, alice } = await members();
        const first = settingFor(workspaceId, alice);
        await reminders.save(first);
        expect(await reminders.find(keyOf(first))).toEqual(first);
        const second = { ...first, enabled: false, timeOfDay: "21:15", nextFireAt: null };
        await reminders.save(second);
        expect(await reminders.find(keyOf(first))).toEqual(second);
      });
    });

    test("listForMember is scoped to the member and ordered by app then key", async () => {
      await withStore(async ({ reminders, members }) => {
        const { workspaceId, alice, bob } = await members();
        await reminders.save(settingFor(workspaceId, alice, { app: "b-app" }));
        await reminders.save(settingFor(workspaceId, alice, { app: "a-app", key: "weekly" }));
        await reminders.save(settingFor(workspaceId, alice, { app: "a-app", key: "daily" }));
        await reminders.save(settingFor(workspaceId, bob));
        const rows = await reminders.listForMember(workspaceId, alice);
        expect(rows.map((r) => `${r.app}/${r.key}`)).toEqual([
          "a-app/daily",
          "a-app/weekly",
          "b-app/daily",
        ]);
      });
    });

    test("listForUser spans workspaces for that member only", async () => {
      await withStore(async ({ reminders, members }) => {
        const first = await members();
        const second = await members();
        await reminders.save(settingFor(first.workspaceId, first.alice));
        await reminders.save(settingFor(second.workspaceId, first.alice));
        await reminders.save(settingFor(first.workspaceId, first.bob));
        expect(await reminders.listForUser(first.alice)).toHaveLength(2);
      });
    });

    test("due returns only enabled reminders at or before now, oldest first, capped", async () => {
      await withStore(async ({ reminders, members }) => {
        const { workspaceId, alice, bob } = await members();
        const early = settingFor(workspaceId, alice, {
          nextFireAt: new Date(AT.getTime() - 2 * HOUR_MS),
        });
        const late = settingFor(workspaceId, bob, { nextFireAt: new Date(AT.getTime() - HOUR_MS) });
        const future = settingFor(workspaceId, alice, { key: "later" });
        const off = settingFor(workspaceId, alice, {
          key: "off",
          enabled: false,
          nextFireAt: new Date(AT.getTime() - HOUR_MS),
        });
        for (const s of [late, future, off, early]) await reminders.save(s);
        const due = await reminders.due(AT, 10);
        expect(due.map((s) => s.key + s.userId)).toEqual(
          [early, late].map((s) => s.key + s.userId),
        );
        expect(await reminders.due(AT, 1)).toHaveLength(1);
      });
    });

    test("advance moves the next fire once; a stale expectation loses", async () => {
      await withStore(async ({ reminders, members }) => {
        const { workspaceId, alice } = await members();
        const setting = settingFor(workspaceId, alice);
        await reminders.save(setting);
        const expected = setting.nextFireAt as Date;
        const next = new Date(expected.getTime() + 24 * HOUR_MS);
        const results = await Promise.all([
          reminders.advance(keyOf(setting), expected, next),
          reminders.advance(keyOf(setting), expected, next),
        ]);
        expect(results.filter(Boolean)).toHaveLength(1);
        expect((await reminders.find(keyOf(setting)))?.nextFireAt).toEqual(next);
      });
    });

    test("satisfaction is per member, reminder and local date", async () => {
      await withStore(async ({ reminders, members }) => {
        const { workspaceId, alice, bob } = await members();
        const key = keyOf(settingFor(workspaceId, alice));
        await reminders.markSatisfied(key, "2026-11-08");
        await reminders.markSatisfied(key, "2026-11-08");
        expect(await reminders.isSatisfied(key, "2026-11-08")).toBe(true);
        expect(await reminders.isSatisfied(key, "2026-11-09")).toBe(false);
        expect(await reminders.isSatisfied({ ...key, userId: bob }, "2026-11-08")).toBe(false);
      });
    });
  });
}
