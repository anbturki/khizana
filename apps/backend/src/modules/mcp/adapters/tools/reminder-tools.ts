import { OPERATION_ACCESS, PLATFORM_APP, TIME_OF_DAY_PATTERN } from "@khizana/shared/host";
import { z } from "zod";
import type {
  ReminderUseCases,
  ReminderView,
} from "../../../reminders/application/reminder-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, appIdParam, isoOrNull } from "./tool-params";

export const REMINDER_TOOL_NAMES = {
  list: "platform_list_reminders",
  set: "platform_set_reminder",
  markDone: "platform_mark_reminder_done",
  setTimeZone: "platform_set_time_zone",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;
const KEY_MAX_CHARS = 64;
const TIME_ZONE_MAX_CHARS = 64;

export interface ReminderToolDeps {
  readonly reminders: Pick<
    ReminderUseCases,
    "list" | "update" | "satisfy" | "setTimeZone" | "timeZone"
  >;
}

const reminderKey = z.string().min(1).max(KEY_MAX_CHARS);

const reminderItem = z.object({
  app: z.string(),
  key: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  timeOfDay: z.string(),
  nextFireAt: z.string().nullable(),
});

function toItem(view: ReminderView) {
  const { app, key, label, enabled, timeOfDay } = view;
  return { app, key, label, enabled, timeOfDay, nextFireAt: isoOrNull(view.nextFireAt) };
}

function list(deps: ReminderToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REMINDER_TOOL_NAMES.list,
      title: "List reminders",
      description:
        "Lists the reminders the user's apps offer, whether each is on, the time of day it " +
        "fires in the user's time zone, and when it fires next. Use it when the user asks what " +
        "they are reminded about or when.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({ timeZone: z.string(), items: z.array(reminderItem) }),
    },
    async (ctx) => {
      const [items, timeZone] = await Promise.all([
        deps.reminders.list(ctx.call),
        deps.reminders.timeZone(ctx.call),
      ]);
      return { output: { timeZone, items: items.map(toItem) }, refs: [] };
    },
  );
}

function set(deps: ReminderToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REMINDER_TOOL_NAMES.set,
      title: "Change a reminder",
      description:
        "Turns one app reminder on or off, or changes the time of day it fires (24-hour HH:MM " +
        "in the user's time zone). Use it when the user asks to be reminded, to stop a " +
        "reminder, or to move it; it changes only their own reminders.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          app: appIdParam,
          key: reminderKey,
          enabled: z.boolean().optional(),
          timeOfDay: z.string().regex(TIME_OF_DAY_PATTERN).optional(),
        })
        .strict(),
      output: reminderItem,
    },
    async (ctx, { app, key, ...patch }) => ({
      output: toItem(await deps.reminders.update(ctx.call, app, key, patch)),
      refs: [],
    }),
  );
}

function markDone(deps: ReminderToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REMINDER_TOOL_NAMES.markDone,
      title: "Mark a reminder done for today",
      description:
        "Marks one app reminder as done for the user's current day, so it does not fire again " +
        "today. Use it when the user says they already did the thing.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z.object({ app: appIdParam, key: reminderKey }).strict(),
      output: z.object({ done: z.literal(true) }),
    },
    async (ctx, { app, key }) => {
      await deps.reminders.satisfy(ctx.call, app, key);
      return { output: { done: true as const }, refs: [] };
    },
  );
}

function setTimeZone(deps: ReminderToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REMINDER_TOOL_NAMES.setTimeZone,
      title: "Set the user's time zone",
      description:
        "Sets the user's IANA time zone, such as Asia/Riyadh, which decides when their " +
        "reminders fire. Use it when the user says where they are or that a reminder came at " +
        "the wrong hour.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z.object({ timeZone: z.string().min(1).max(TIME_ZONE_MAX_CHARS) }).strict(),
      output: z.object({ timeZone: z.string() }),
    },
    async (ctx, { timeZone }) => {
      await deps.reminders.setTimeZone(ctx.call, timeZone);
      return { output: { timeZone }, refs: [] };
    },
  );
}

export function createReminderTools(deps: ReminderToolDeps): readonly McpTool[] {
  return [list(deps), set(deps), markDone(deps), setTimeZone(deps)];
}
