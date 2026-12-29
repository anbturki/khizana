import {
  ALL_CATEGORIES_SCOPE,
  type HostLimits,
  NOTIFICATION_SETTING_SCOPES,
  NOTIFY_CHANNELS,
  OPERATION_ACCESS,
  PLATFORM_APP,
  type ResourceRef,
} from "@khizana/shared/host";
import { z } from "zod";
import type {
  MarkReadTarget,
  NotificationView,
  NotifyUseCases,
} from "../../../notify/core/use-case-types";
import { cursorParam } from "../../../shared/http/request-input";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { resolvedItem, toResolvedItem } from "./platform-tools";
import { ANY_MEMBER, appIdParam, isoOrNull, pageLimitParam } from "./tool-params";

export const NOTIFICATION_TOOL_NAMES = {
  list: "platform_list_notifications",
  markRead: "platform_mark_notifications_read",
  listSettings: "platform_list_notification_settings",
  setSetting: "platform_set_notification_setting",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;
const NOTIFICATION_ID_MAX_CHARS = 128;

export interface NotificationToolDeps {
  readonly notify: Pick<
    NotifyUseCases,
    "listNotifications" | "markRead" | "listSettings" | "setSetting"
  >;
  readonly limits: HostLimits;
}

const channelSetting = z.object({
  app: z.string(),
  category: z.enum(NOTIFICATION_SETTING_SCOPES),
  channel: z.enum(NOTIFY_CHANNELS),
  enabled: z.boolean(),
});

interface MarkReadFields {
  readonly ids?: readonly string[];
  readonly before?: string;
}

function toMarkReadTarget(fields: MarkReadFields, ctx: z.RefinementCtx): MarkReadTarget {
  const { ids, before } = fields;
  if (ids !== undefined && before === undefined) return { ids };
  if (before !== undefined && ids === undefined) return { before: new Date(before) };
  ctx.addIssue({ code: "custom", message: "Pass either ids or before, not both." });
  return z.NEVER;
}

function toItem(notification: NotificationView) {
  const { subject } = notification;
  return {
    id: notification.id,
    app: notification.app,
    title: notification.title,
    body: notification.body,
    subject: subject === null ? null : toResolvedItem(subject),
    createdAt: notification.createdAt.toISOString(),
    readAt: isoOrNull(notification.readAt),
  };
}

function subjectRefs(notifications: readonly NotificationView[]): readonly ResourceRef[] {
  return notifications.flatMap((notification) => notification.subject?.ref ?? []);
}

function list(deps: NotificationToolDeps): McpTool {
  const maxPage = deps.limits.notificationsMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: NOTIFICATION_TOOL_NAMES.list,
      title: "List notifications",
      description:
        "Lists the user's notifications from their apps, newest first, at most " +
        `${maxPage} at a time. Use it when the user asks what they missed or what needs their ` +
        "attention; pass unreadOnly for new ones only, and when hasMore is true pass nextCursor " +
        "back as cursor. An item the user can no longer open comes back unavailable.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          unreadOnly: z.boolean().default(false),
          cursor: cursorParam.optional(),
          limit: pageLimitParam(maxPage).optional(),
        })
        .strict(),
      output: z.object({
        items: z.array(
          z.object({
            id: z.string(),
            app: z.string(),
            title: z.string(),
            body: z.string(),
            subject: resolvedItem.nullable(),
            createdAt: z.string(),
            readAt: z.string().nullable(),
          }),
        ),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
      }),
    },
    async (ctx, input) => {
      const page = await deps.notify.listNotifications(ctx.call, input);
      const output = {
        items: page.items.map(toItem),
        hasMore: page.hasMore,
        nextCursor: page.nextCursor,
      };
      return { output, refs: subjectRefs(page.items) };
    },
  );
}

function markRead(deps: NotificationToolDeps): McpTool {
  const maxIds = deps.limits.notificationsMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: NOTIFICATION_TOOL_NAMES.markRead,
      title: "Mark notifications read",
      description:
        "Marks the user's notifications as read: the ones listed in ids, or every one created " +
        "before a time. Use it once you have shown the user their notifications, or when they " +
        "ask to clear them. Pass ids or before, not both.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          ids: z
            .array(z.string().min(1).max(NOTIFICATION_ID_MAX_CHARS))
            .min(1)
            .max(maxIds)
            .optional(),
          before: z.iso
            .datetime({ offset: true })
            .optional()
            .describe("An ISO 8601 date-time; everything created before it is marked."),
        })
        .strict()
        .transform(toMarkReadTarget),
      output: z.object({ updated: z.number().int() }),
    },
    async (ctx, target) => ({ output: await deps.notify.markRead(ctx.call, target), refs: [] }),
  );
}

function listSettings(deps: NotificationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: NOTIFICATION_TOOL_NAMES.listSettings,
      title: "Notification settings",
      description:
        "Lists, for each app the user can open and each category of notification (all, general, " +
        "reminder, agent activity), which channels (in the app, email) they get it on. Use it when the user asks how they are notified, or why they did or " +
        "did not get an email.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({ items: z.array(channelSetting) }),
    },
    async (ctx) => {
      const items = await deps.notify.listSettings(ctx.call);
      return { output: { items: [...items] }, refs: [] };
    },
  );
}

function setSetting(deps: NotificationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: NOTIFICATION_TOOL_NAMES.setSetting,
      title: "Change a notification setting",
      description:
        "Turns one app's notifications on one channel on or off for the user, for all of its " +
        "categories or just one (such as agent activity). Use it when the user asks to mute or " +
        "unmute an app or a kind of notification; it changes only their own settings.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          app: appIdParam,
          category: z
            .enum(NOTIFICATION_SETTING_SCOPES)
            .default(ALL_CATEGORIES_SCOPE)
            .describe('One category, or "all" for every category of the app.'),
          channel: z.enum(NOTIFY_CHANNELS),
          enabled: z.boolean(),
        })
        .strict(),
      output: channelSetting,
    },
    async (ctx, input) => ({ output: await deps.notify.setSetting(ctx.call, input), refs: [] }),
  );
}

export function createNotificationTools(deps: NotificationToolDeps): readonly McpTool[] {
  return [list(deps), markRead(deps), listSettings(deps), setSetting(deps)];
}
