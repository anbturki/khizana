import { fetchKeysetPage, type KeysetCursor, type KeysetCursorCodec } from "@anbase/db";
import type {
  InboxQuery,
  NewNotification,
  NotificationInbox,
  NotificationRow,
  NotificationSettings,
} from "../core/notification-store";
import type { ChannelSetting, MarkReadTarget } from "../core/use-case-types";

interface StoredChoice extends ChannelSetting {
  readonly workspaceId: string;
  readonly userId: string;
}

export interface MemoryNotificationStore {
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
  readonly rows: readonly NotificationRow[];
}

function newestFirst(left: NotificationRow, right: NotificationRow): number {
  const byTime = right.createdAt.getTime() - left.createdAt.getTime();
  if (byTime !== 0) return byTime;
  if (right.id > left.id) return 1;
  if (right.id < left.id) return -1;
  return 0;
}

function isBefore(row: NotificationRow, cursor: KeysetCursor<string> | null): boolean {
  if (cursor === null) return true;
  const cursorTime = new Date(cursor.sortValue).getTime();
  const time = row.createdAt.getTime();
  return time < cursorTime || (time === cursorTime && row.id < cursor.id);
}

function collides(existing: NotificationRow, candidate: NewNotification): boolean {
  const keyed = candidate.key !== null && existing.key === candidate.key;
  return (
    keyed &&
    existing.workspaceId === candidate.workspaceId &&
    existing.recipientUserId === candidate.recipientUserId &&
    existing.app === candidate.app
  );
}

function inTarget(row: NotificationRow, target: MarkReadTarget): boolean {
  if ("ids" in target) return target.ids.includes(row.id);
  return row.createdAt < target.before;
}

export function createMemoryNotificationStore(
  cursors: Pick<KeysetCursorCodec, "encode">,
): MemoryNotificationStore {
  let rows: NotificationRow[] = [];
  let choices: StoredChoice[] = [];

  const owned = (row: NotificationRow, workspaceId: string, userId: string) =>
    row.workspaceId === workspaceId && row.recipientUserId === userId;

  function listed(query: InboxQuery): NotificationRow[] {
    return rows
      .filter((row) => owned(row, query.workspaceId, query.recipientUserId))
      .filter((row) => query.apps.includes(row.app))
      .filter((row) => !query.unreadOnly || row.readAt === null)
      .filter((row) => isBefore(row, query.cursor))
      .sort(newestFirst);
  }

  const inbox: NotificationInbox = {
    async insertMany(candidates) {
      const added: NotificationRow[] = [];
      for (const candidate of candidates) {
        if (rows.some((existing) => collides(existing, candidate))) continue;
        const row = { ...candidate, id: crypto.randomUUID() };
        rows.push(row);
        added.push(row);
      }
      return added;
    },
    async find(workspaceId, userId, id) {
      return rows.find((row) => owned(row, workspaceId, userId) && row.id === id) ?? null;
    },
    async list(query) {
      return fetchKeysetPage(
        async (limit) => listed(query).slice(0, limit),
        query.limit,
        (last) => cursors.encode({ sortValue: last.createdAt.toISOString(), id: last.id }),
      );
    },
    async markRead(workspaceId, userId, target, at) {
      let updated = 0;
      rows = rows.map((row) => {
        const marks =
          owned(row, workspaceId, userId) && row.readAt === null && inTarget(row, target);
        if (!marks) return row;
        updated += 1;
        return { ...row, readAt: at };
      });
      return updated;
    },
  };

  const settings: NotificationSettings = {
    async listFor(workspaceId, userId) {
      return choices
        .filter((choice) => choice.workspaceId === workspaceId && choice.userId === userId)
        .map(({ app, category, channel, enabled }) => ({ app, category, channel, enabled }));
    },
    async forApp(workspaceId, userIds, app) {
      return choices
        .filter((choice) => choice.workspaceId === workspaceId && choice.app === app)
        .filter((choice) => userIds.includes(choice.userId))
        .map(({ userId, category, channel, enabled }) => ({
          userId,
          category,
          channel,
          enabled,
        }));
    },
    async set(workspaceId, userId, setting) {
      const same = (choice: StoredChoice) =>
        choice.workspaceId === workspaceId &&
        choice.userId === userId &&
        choice.app === setting.app &&
        choice.category === setting.category &&
        choice.channel === setting.channel;
      choices = [...choices.filter((choice) => !same(choice)), { workspaceId, userId, ...setting }];
    },
  };

  return {
    inbox,
    settings,
    get rows() {
      return [...rows];
    },
  };
}
