import type { KeysetPage } from "@anbase/db";
import type { ReferenceCard } from "@khizana/host-sdk";
import type { ResourceRef } from "@khizana/shared/host";
import { resolvedFrom } from "../../references/core/reference-rules";
import { type CallContext, resolveContext } from "../../shared/call-context";
import type { NotificationRow } from "./notification-store";
import { callerUserId, invalid, type NotifyUseCaseDeps } from "./use-case-deps";
import type { MarkReadTarget, NotificationListQuery, NotificationView } from "./use-case-types";

function subjectOf(row: NotificationRow): ResourceRef | null {
  if (row.subject === null) return null;
  return { app: row.app, kind: row.subject.kind, id: row.subject.id };
}

function toView(row: NotificationRow, cards: ReadonlyMap<string, ReferenceCard>): NotificationView {
  const subject = subjectOf(row);
  return {
    id: row.id,
    app: row.app,
    title: row.title,
    body: row.body,
    subject: subject === null ? null : resolvedFrom(subject, cards),
    createdAt: row.createdAt,
    readAt: row.readAt,
  };
}

/** The caller's own inbox, limited to apps they may still open. */
export function createInboxReads(deps: NotifyUseCaseDeps) {
  const { appAccess, inbox, guarded, cursors, limits } = deps;

  function pageLimit(requested: number | undefined): number {
    const limit = Math.trunc(requested ?? limits.notificationsPageSize);
    return Math.min(Math.max(limit, 1), limits.notificationsMaxPageSize);
  }

  async function listNotifications(
    ctx: CallContext,
    query: NotificationListQuery,
  ): Promise<KeysetPage<NotificationView>> {
    const access = await appAccess.forCaller(ctx);
    const cursor = query.cursor === undefined ? null : cursors.decode(query.cursor, String);
    const page = await inbox.list({
      workspaceId: ctx.workspaceId,
      recipientUserId: callerUserId(ctx),
      apps: [...access.accessible],
      unreadOnly: query.unreadOnly,
      cursor,
      limit: pageLimit(query.limit),
    });
    const subjects = page.items.flatMap((row) => subjectOf(row) ?? []);
    const cards = subjects.length
      ? await guarded.cards(resolveContext(ctx, access.role), subjects, access.accessible)
      : new Map<string, ReferenceCard>();
    return { ...page, items: page.items.map((row) => toView(row, cards)) };
  }

  async function markRead(
    ctx: CallContext,
    target: MarkReadTarget,
  ): Promise<{ readonly updated: number }> {
    await appAccess.forCaller(ctx);
    const tooMany = "ids" in target && target.ids.length > limits.notificationsMaxPageSize;
    if (tooMany) throw invalid("ids", `At most ${limits.notificationsMaxPageSize} at a time.`);
    const updated = await inbox.markRead(ctx.workspaceId, callerUserId(ctx), target, deps.clock());
    return { updated };
  }

  return { listNotifications, markRead };
}
