import { TIME_OF_DAY_PATTERN } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { workspaceParams } from "../../shared/http/workspace-params";
import type { ReminderUseCases, ReminderView } from "../application/reminder-use-cases";

const HTTP_NO_CONTENT = 204;
const APP_ID_MAX_CHARS = 64;
const KEY_MAX_CHARS = 64;
const TIME_ZONE_MAX_CHARS = 64;

const reminderParams = workspaceParams.extend({
  app: z.string().min(1).max(APP_ID_MAX_CHARS),
  key: z.string().min(1).max(KEY_MAX_CHARS),
});

const patchBody = z
  .object({
    enabled: z.boolean().optional(),
    timeOfDay: z.string().regex(TIME_OF_DAY_PATTERN).optional(),
  })
  .strict();

const timeZoneBody = z.object({ timeZone: z.string().min(1).max(TIME_ZONE_MAX_CHARS) }).strict();

function toWire(view: ReminderView) {
  return { ...view, nextFireAt: view.nextFireAt?.toISOString() ?? null };
}

export interface ReminderRoutesDeps {
  readonly reminders: Pick<
    ReminderUseCases,
    "list" | "update" | "satisfy" | "setTimeZone" | "timeZone"
  >;
  readonly caller: CallerPluginOptions;
}

/** The signed-in member's own reminders and time zone. */
export function reminderRoutes(deps: ReminderRoutesDeps) {
  const { reminders } = deps;
  return new Elysia()
    .use(callerPlugin(deps.caller))
    .get(
      "/api/workspaces/:workspaceId/reminders",
      async ({ caller, params: { workspaceId } }) => {
        const ctx = inWorkspace(caller, workspaceId);
        const [items, timeZone] = await Promise.all([reminders.list(ctx), reminders.timeZone(ctx)]);
        return { data: items.map(toWire), timeZone };
      },
      { params: workspaceParams },
    )
    .patch(
      "/api/workspaces/:workspaceId/reminders/:app/:key",
      async ({ caller, params: { workspaceId, app, key }, body }) =>
        toWire(await reminders.update(inWorkspace(caller, workspaceId), app, key, body)),
      { params: reminderParams, body: patchBody },
    )
    .post(
      "/api/workspaces/:workspaceId/reminders/:app/:key/satisfy",
      async ({ caller, params: { workspaceId, app, key }, set }) => {
        await reminders.satisfy(inWorkspace(caller, workspaceId), app, key);
        set.status = HTTP_NO_CONTENT;
      },
      { params: reminderParams },
    )
    .put(
      "/api/me/time_zone",
      async ({ caller, body, set }) => {
        await reminders.setTimeZone(caller, body.timeZone);
        set.status = HTTP_NO_CONTENT;
      },
      { body: timeZoneBody },
    );
}
