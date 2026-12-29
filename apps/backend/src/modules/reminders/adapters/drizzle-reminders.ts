import {
  type HostDbExecutor,
  memberTimeZone,
  reminderSatisfaction,
  reminderSetting,
} from "@khizana/db/host";
import { and, asc, eq, isNotNull, lte } from "drizzle-orm";
import type { ReminderKey, ReminderRepository } from "../application/reminder-store";

function matches(key: ReminderKey) {
  return and(
    eq(reminderSetting.workspaceId, key.workspaceId),
    eq(reminderSetting.userId, key.userId),
    eq(reminderSetting.app, key.app),
    eq(reminderSetting.key, key.key),
  );
}

export function createDrizzleReminders(exec: HostDbExecutor): ReminderRepository {
  return {
    async timeZoneOf(userId) {
      const [row] = await exec
        .select({ timeZone: memberTimeZone.timeZone })
        .from(memberTimeZone)
        .where(eq(memberTimeZone.userId, userId))
        .limit(1);
      return row?.timeZone ?? null;
    },

    async setTimeZone(userId, timeZone) {
      await exec
        .insert(memberTimeZone)
        .values({ userId, timeZone })
        .onConflictDoUpdate({
          target: memberTimeZone.userId,
          set: { timeZone, updatedAt: new Date() },
        });
    },

    async find(key) {
      const [row] = await exec.select().from(reminderSetting).where(matches(key)).limit(1);
      return row ? toSetting(row) : null;
    },

    async listForMember(workspaceId, userId) {
      const rows = await exec
        .select()
        .from(reminderSetting)
        .where(
          and(eq(reminderSetting.workspaceId, workspaceId), eq(reminderSetting.userId, userId)),
        )
        .orderBy(asc(reminderSetting.app), asc(reminderSetting.key));
      return rows.map(toSetting);
    },

    async listForUser(userId) {
      const rows = await exec
        .select()
        .from(reminderSetting)
        .where(eq(reminderSetting.userId, userId));
      return rows.map(toSetting);
    },

    async save(setting) {
      const { enabled, timeOfDay, nextFireAt } = setting;
      await exec
        .insert(reminderSetting)
        .values(setting)
        .onConflictDoUpdate({
          target: [
            reminderSetting.workspaceId,
            reminderSetting.userId,
            reminderSetting.app,
            reminderSetting.key,
          ],
          set: { enabled, timeOfDay, nextFireAt, updatedAt: new Date() },
        });
    },

    async due(now, limit) {
      const rows = await exec
        .select()
        .from(reminderSetting)
        .where(
          and(
            eq(reminderSetting.enabled, true),
            isNotNull(reminderSetting.nextFireAt),
            lte(reminderSetting.nextFireAt, now),
          ),
        )
        .orderBy(asc(reminderSetting.nextFireAt))
        .limit(limit);
      return rows.map(toSetting);
    },

    async advance(key, expected, next) {
      const rows = await exec
        .update(reminderSetting)
        .set({ nextFireAt: next, updatedAt: new Date() })
        .where(and(matches(key), eq(reminderSetting.nextFireAt, expected)))
        .returning({ key: reminderSetting.key });
      return rows.length === 1;
    },

    async markSatisfied(key, localDate) {
      await exec
        .insert(reminderSatisfaction)
        .values({ ...key, localDate })
        .onConflictDoNothing();
    },

    async isSatisfied(key, localDate) {
      const [row] = await exec
        .select({ key: reminderSatisfaction.key })
        .from(reminderSatisfaction)
        .where(
          and(
            eq(reminderSatisfaction.workspaceId, key.workspaceId),
            eq(reminderSatisfaction.userId, key.userId),
            eq(reminderSatisfaction.app, key.app),
            eq(reminderSatisfaction.key, key.key),
            eq(reminderSatisfaction.localDate, localDate),
          ),
        )
        .limit(1);
      return row !== undefined;
    },
  };
}

function toSetting(row: typeof reminderSetting.$inferSelect) {
  const { workspaceId, userId, app, key, enabled, timeOfDay, nextFireAt } = row;
  return { workspaceId, userId, app, key, enabled, timeOfDay, nextFireAt };
}
