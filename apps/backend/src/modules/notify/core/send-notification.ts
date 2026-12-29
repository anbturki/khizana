import { ForbiddenError, NotFoundError, RateLimitedError } from "@anbase/errors";
import type { NotifyInput, NotifyRecipients } from "@khizana/host-sdk";
import {
  DEFAULT_NOTIFICATION_CATEGORY,
  IN_APP_CHANNEL,
  NOTIFY_RECIPIENT_KIND,
  type NotifyChannel,
  OUTBOUND_CHANNELS,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { NewJobRun, RunRef } from "../../jobs/core/use-case-types";
import type { CallContext } from "../../shared/call-context";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { Recipient } from "./channel-sender";
import { deliveryRun } from "./delivery";
import type { NewNotification, NotificationRow } from "./notification-store";
import type { NotifyingApp, RecipientFilter } from "./recipient-directory";
import { channelsByUser, reaches } from "./routing";
import { invalid, type NotifyUseCaseDeps } from "./use-case-deps";

const EDITOR: WorkspaceRole = "editor";
const KEY_MAX_CHARS = 200;
const SUBJECT_PART_MAX_CHARS = 128;
const RATE_KEY_SEPARATOR = ":";
const RATE_KEY_PREFIX = "notify";

interface Delivery {
  readonly recipient: Recipient;
  readonly channels: ReadonlySet<NotifyChannel>;
}

function checkContent(input: NotifyInput, deps: NotifyUseCaseDeps): void {
  const { limits } = deps;
  const title = input.title.trim();
  if (title === "") throw invalid("title", "A notification needs a title.");
  if (title.length > limits.notifyTitleChars) {
    throw invalid("title", `At most ${limits.notifyTitleChars} characters.`);
  }
  if (input.body.length > limits.notifyBodyChars) {
    throw invalid("body", `At most ${limits.notifyBodyChars} characters.`);
  }
  if (input.key !== undefined && input.key.length > KEY_MAX_CHARS) {
    throw invalid("key", `At most ${KEY_MAX_CHARS} characters.`);
  }
  const subjectTooLong =
    input.subject !== undefined &&
    Math.max(input.subject.kind.length, input.subject.id.length) > SUBJECT_PART_MAX_CHARS;
  if (subjectTooLong) throw invalid("subject", "This is not one of the app's own resources.");
}

function runsFor(
  rows: readonly NotificationRow[],
  channelsOf: ReadonlyMap<string, ReadonlySet<NotifyChannel>>,
  dueAt: Date,
): readonly NewJobRun[] {
  return rows.flatMap((row) => {
    const channels = channelsOf.get(row.recipientUserId);
    const outbound = OUTBOUND_CHANNELS.filter((channel) => channels?.has(channel));
    return outbound.map((channel) => deliveryRun(row, channel, dueAt));
  });
}

function directoryFilter(to: NotifyRecipients): RecipientFilter {
  switch (to.kind) {
    case NOTIFY_RECIPIENT_KIND.users:
      return { userIds: [...new Set(to.userIds)] };
    case NOTIFY_RECIPIENT_KIND.members:
      return {};
  }
}

function addressed(to: NotifyRecipients, role: WorkspaceRole): boolean {
  switch (to.kind) {
    case NOTIFY_RECIPIENT_KIND.users:
      return true;
    case NOTIFY_RECIPIENT_KIND.members:
      return meetsRole(role, to.minRole);
  }
}

export function createSendNotification(deps: NotifyUseCaseDeps) {
  const { appAccess, apps, recipients, settings, uow, dispatcher, rateLimiter, limits } = deps;

  async function requireSender(ctx: CallContext, appId: string): Promise<NotifyingApp> {
    const access = await appAccess.forCaller(ctx);
    if (!access.accessible.has(appId)) throw new NotFoundError();
    if (!meetsRole(access.role, EDITOR)) throw new ForbiddenError();
    const app = await apps.find(ctx.workspaceId, appId);
    if (app === null) throw new NotFoundError();
    return app;
  }

  async function admit(ctx: CallContext, appId: string): Promise<void> {
    const key = [RATE_KEY_PREFIX, ctx.workspaceId, appId].join(RATE_KEY_SEPARATOR);
    const result = await rateLimiter.admit(key);
    if (!result.allowed) throw new RateLimitedError(result.retryAfterMs);
  }

  async function resolveDeliveries(
    ctx: CallContext,
    appId: string,
    app: NotifyingApp,
    to: NotifyRecipients,
    input: NotifyInput,
  ): Promise<readonly Delivery[]> {
    const members = await recipients.members(ctx.workspaceId, directoryFilter(to));
    const reached = members.filter(
      (member) => addressed(to, member.role) && reaches(appId, app, member.role),
    );
    if (reached.length > limits.notifyRecipientsPerSend) {
      throw invalid("to", `At most ${limits.notifyRecipientsPerSend} recipients per send.`);
    }
    const userIds = reached.map((recipient) => recipient.userId);
    const stored = await settings.forApp(ctx.workspaceId, userIds, appId);
    const byUser = channelsByUser(userIds, stored, input.category ?? DEFAULT_NOTIFICATION_CATEGORY);
    return reached
      .map((recipient) => ({ recipient, channels: byUser.get(recipient.userId) ?? new Set() }))
      .filter((delivery) => delivery.channels.size);
  }

  function toNotification(
    ctx: CallContext,
    appId: string,
    input: NotifyInput,
    delivery: Delivery,
    now: Date,
  ): NewNotification {
    const inApp = delivery.channels.has(IN_APP_CHANNEL);
    return {
      workspaceId: ctx.workspaceId,
      recipientUserId: delivery.recipient.userId,
      app: appId,
      category: input.category ?? DEFAULT_NOTIFICATION_CATEGORY,
      title: input.title.trim(),
      body: input.body,
      subject: input.subject ?? null,
      key: input.key ?? null,
      createdAt: now,
      readAt: inApp ? null : now,
    };
  }

  async function dispatchAfterCommit(ctx: CallContext, refs: readonly RunRef[]): Promise<void> {
    if (!refs.length) return;
    try {
      await dispatcher.dispatch(refs);
    } catch (error) {
      // The rows are committed; the tick re-dispatches runs left undispatched.
      deps.logger.warn(
        { requestId: ctx.requestId, runs: refs.length, err: error },
        "dispatch failed",
      );
    }
  }

  async function sendNotification(
    ctx: CallContext,
    appId: string,
    input: NotifyInput,
  ): Promise<{ readonly notified: number }> {
    const app = await requireSender(ctx, appId);
    checkContent(input, deps);
    const named = input.to.kind === NOTIFY_RECIPIENT_KIND.users ? input.to.userIds.length : 0;
    if (named > limits.notifyRecipientsPerSend) {
      throw invalid("to", `At most ${limits.notifyRecipientsPerSend} recipients per send.`);
    }
    await admit(ctx, appId);
    const deliveries = await resolveDeliveries(ctx, appId, app, input.to, input);
    if (!deliveries.length) return { notified: 0 };

    const now = deps.clock();
    const channelsOf = new Map(
      deliveries.map(({ recipient, channels }) => [recipient.userId, channels]),
    );
    const { added, refs } = await uow.run(async (scope) => {
      const rows = deliveries.map((delivery) => toNotification(ctx, appId, input, delivery, now));
      const inserted = await scope.inbox.insertMany(rows);
      const runs = runsFor(inserted, channelsOf, now);
      const queued = runs.length ? await scope.runs.enqueue(runs) : [];
      return { added: inserted.length, refs: queued };
    });
    await dispatchAfterCommit(ctx, refs);
    return { notified: added };
  }

  return { sendNotification };
}
