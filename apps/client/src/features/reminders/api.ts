import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";

const reminderSchema = z.object({
  app: z.string(),
  key: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  timeOfDay: z.string(),
  nextFireAt: z.string().nullable(),
});
const remindersSchema = z.object({ timeZone: z.string(), data: z.array(reminderSchema) });
const emptySchema = z.unknown();

export type Reminder = z.output<typeof reminderSchema>;
export type Reminders = z.output<typeof remindersSchema>;

export interface ReminderPatch {
  readonly enabled?: boolean;
  readonly timeOfDay?: string;
}

const TIME_ZONE_PATH = "/api/me/time_zone";

function remindersPath(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/reminders`;
}

export const remindersApi = {
  list: (workspaceId: string) => contractRequest(remindersSchema, remindersPath(workspaceId)),

  update: (workspaceId: string, app: string, key: string, patch: ReminderPatch) =>
    contractRequest(
      reminderSchema,
      `${remindersPath(workspaceId)}/${encodeURIComponent(app)}/${encodeURIComponent(key)}`,
      { method: "PATCH", body: patch },
    ),

  setTimeZone: (timeZone: string) =>
    contractRequest(emptySchema, TIME_ZONE_PATH, { method: "PUT", body: { timeZone } }),
};
