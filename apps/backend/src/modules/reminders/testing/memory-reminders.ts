import type {
  ReminderKey,
  ReminderRepository,
  ReminderSetting,
} from "../application/reminder-store";

function idOf(key: ReminderKey): string {
  return JSON.stringify([key.workspaceId, key.userId, key.app, key.key]);
}

export function createMemoryReminders(): ReminderRepository {
  const zones = new Map<string, string>();
  const settings = new Map<string, ReminderSetting>();
  const satisfied = new Set<string>();

  return {
    async timeZoneOf(userId) {
      return zones.get(userId) ?? null;
    },
    async setTimeZone(userId, timeZone) {
      zones.set(userId, timeZone);
    },
    async find(key) {
      return settings.get(idOf(key)) ?? null;
    },
    async listForMember(workspaceId, userId) {
      return [...settings.values()]
        .filter((s) => s.workspaceId === workspaceId && s.userId === userId)
        .sort((a, b) => a.app.localeCompare(b.app) || a.key.localeCompare(b.key));
    },
    async listForUser(userId) {
      return [...settings.values()].filter((s) => s.userId === userId);
    },
    async save(setting) {
      settings.set(idOf(setting), setting);
    },
    async due(now, limit) {
      return [...settings.values()]
        .filter((s) => s.enabled && s.nextFireAt !== null && s.nextFireAt <= now)
        .sort((a, b) => (a.nextFireAt?.getTime() ?? 0) - (b.nextFireAt?.getTime() ?? 0))
        .slice(0, limit);
    },
    async advance(key, expected, next) {
      const current = settings.get(idOf(key));
      if (current?.nextFireAt?.getTime() !== expected.getTime()) return false;
      settings.set(idOf(key), { ...current, nextFireAt: next });
      return true;
    },
    async markSatisfied(key, localDate) {
      satisfied.add(JSON.stringify([idOf(key), localDate]));
    },
    async isSatisfied(key, localDate) {
      return satisfied.has(JSON.stringify([idOf(key), localDate]));
    },
  };
}
