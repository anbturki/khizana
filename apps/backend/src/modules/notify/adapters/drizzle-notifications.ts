import {
  fetchKeysetPage,
  type KeysetCursorCodec,
  type KeysetDirection,
  keysetOrderBy,
  keysetSeek,
} from "@anbase/db";
import { type HostDbExecutor, notification, notificationSetting } from "@khizana/db/host";
import type { OwnRef } from "@khizana/host-sdk";
import { and, eq, inArray, isNull, lt, type SQL } from "drizzle-orm";
import { z } from "zod";
import type {
  InboxQuery,
  NewNotification,
  NotificationInbox,
  NotificationRow,
  NotificationSettings,
} from "../core/notification-store";
import type { MarkReadTarget } from "../core/use-case-types";

type StoredNotification = typeof notification.$inferSelect;

const INBOX_ORDER = "desc" satisfies KeysetDirection;
const storedId = z.guid();

function isStoredId(id: string): boolean {
  return storedId.safeParse(id).success;
}

function subjectOf({ subjectKind, subjectId }: StoredNotification): OwnRef | null {
  if (subjectKind === null || subjectId === null) return null;
  return { kind: subjectKind, id: subjectId };
}

function toRow(stored: StoredNotification): NotificationRow {
  return {
    id: stored.id,
    workspaceId: stored.workspaceId,
    recipientUserId: stored.recipientUserId,
    app: stored.app,
    category: stored.category,
    title: stored.title,
    body: stored.body,
    subject: subjectOf(stored),
    key: stored.key,
    createdAt: stored.createdAt,
    readAt: stored.readAt,
  };
}

function toValues(row: NewNotification) {
  return {
    workspaceId: row.workspaceId,
    recipientUserId: row.recipientUserId,
    app: row.app,
    category: row.category,
    title: row.title,
    body: row.body,
    subjectKind: row.subject?.kind ?? null,
    subjectId: row.subject?.id ?? null,
    key: row.key,
    createdAt: row.createdAt,
    readAt: row.readAt,
  };
}

function ownedBy(workspaceId: string, recipientUserId: string): SQL | undefined {
  return and(
    eq(notification.workspaceId, workspaceId),
    eq(notification.recipientUserId, recipientUserId),
  );
}

function markedBy(target: MarkReadTarget): SQL | undefined {
  if ("ids" in target) return inArray(notification.id, target.ids.filter(isStoredId));
  return lt(notification.createdAt, target.before);
}

export interface DrizzleNotificationInboxOptions {
  readonly cursors: Pick<KeysetCursorCodec, "encode">;
}

export function createDrizzleNotificationInbox(
  exec: HostDbExecutor,
  options: DrizzleNotificationInboxOptions,
): NotificationInbox {
  function listed(query: InboxQuery, limit: number) {
    const after = query.cursor
      ? keysetSeek(notification.createdAt, notification.id, query.cursor, INBOX_ORDER)
      : undefined;
    return exec
      .select()
      .from(notification)
      .where(
        and(
          ownedBy(query.workspaceId, query.recipientUserId),
          inArray(notification.app, [...query.apps]),
          query.unreadOnly ? isNull(notification.readAt) : undefined,
          after,
        ),
      )
      .orderBy(...keysetOrderBy(notification.createdAt, notification.id, INBOX_ORDER))
      .limit(limit);
  }

  return {
    async insertMany(rows) {
      if (!rows.length) return [];
      const inserted = await exec
        .insert(notification)
        .values(rows.map(toValues))
        .onConflictDoNothing()
        .returning();
      return inserted.map(toRow);
    },

    async find(workspaceId, recipientUserId, id) {
      if (!isStoredId(id)) return null;
      const [stored] = await exec
        .select()
        .from(notification)
        .where(and(ownedBy(workspaceId, recipientUserId), eq(notification.id, id)));
      return stored === undefined ? null : toRow(stored);
    },

    async list(query) {
      const empty = { items: [], hasMore: false, nextCursor: null };
      if (!query.apps.length) return empty;
      const page = await fetchKeysetPage(
        (limit) => listed(query, limit),
        query.limit,
        (last) => options.cursors.encode({ sortValue: last.createdAt.toISOString(), id: last.id }),
      );
      return { ...page, items: page.items.map(toRow) };
    },

    async markRead(workspaceId, recipientUserId, target, at) {
      const updated = await exec
        .update(notification)
        .set({ readAt: at })
        .where(
          and(ownedBy(workspaceId, recipientUserId), isNull(notification.readAt), markedBy(target)),
        )
        .returning({ id: notification.id });
      return updated.length;
    },
  };
}

export function createDrizzleNotificationSettings(exec: HostDbExecutor): NotificationSettings {
  const ownedSettings = (workspaceId: string, userId: string) =>
    and(eq(notificationSetting.workspaceId, workspaceId), eq(notificationSetting.userId, userId));

  return {
    async listFor(workspaceId, userId) {
      return exec
        .select({
          app: notificationSetting.app,
          category: notificationSetting.category,
          channel: notificationSetting.channel,
          enabled: notificationSetting.enabled,
        })
        .from(notificationSetting)
        .where(ownedSettings(workspaceId, userId));
    },

    async forApp(workspaceId, userIds, app) {
      if (!userIds.length) return [];
      return exec
        .select({
          userId: notificationSetting.userId,
          category: notificationSetting.category,
          channel: notificationSetting.channel,
          enabled: notificationSetting.enabled,
        })
        .from(notificationSetting)
        .where(
          and(
            eq(notificationSetting.workspaceId, workspaceId),
            eq(notificationSetting.app, app),
            inArray(notificationSetting.userId, [...userIds]),
          ),
        );
    },

    async set(workspaceId, userId, setting, at) {
      await exec
        .insert(notificationSetting)
        .values({ workspaceId, userId, ...setting, createdAt: at, updatedAt: at })
        .onConflictDoUpdate({
          target: [
            notificationSetting.workspaceId,
            notificationSetting.userId,
            notificationSetting.app,
            notificationSetting.category,
            notificationSetting.channel,
          ],
          set: { enabled: setting.enabled, updatedAt: at },
        });
    },
  };
}
