import { WIDGET_LIMITS, WIDGET_SIZES, widgetSourceSchema } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type BodyCap, refuseOversizedBody } from "../../shared/http/body-cap";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { workspaceParams } from "../../shared/http/workspace-params";
import type { WidgetDataUseCases } from "../application/widget-data-use-cases";
import { bodyTooLarge } from "../application/widget-rules";
import type { WidgetUseCases } from "../application/widget-use-cases";
import type { WidgetView } from "../application/widget-views";

const BASE = "/api/workspaces/:workspaceId/home-widgets";
const WIDGETS_BODY_CAP: BodyCap = {
  path: /^\/api\/workspaces\/[^/]+\/home-widgets(\/|$)/,
  maxBytes: WIDGET_LIMITS.requestBytes,
  tooLarge: bodyTooLarge,
};

const widgetParams = workspaceParams.extend({ widgetId: z.uuid() });
const size = z.enum(WIDGET_SIZES);
const addBody = z
  .object({
    widgets: z
      .array(z.object({ source: widgetSourceSchema, size: size.optional() }).strict())
      .min(1)
      .max(WIDGET_LIMITS.perBatch),
  })
  .strict();
const arrangeBody = z
  .object({
    position: z.number().int().min(0).max(WIDGET_LIMITS.perMember).optional(),
    size: size.optional(),
  })
  .strict();

const REVEAL_SEPARATOR = ",";
// Widget ids the member asked to see the values of, comma separated in `?reveal=`.
const contentQuery = z
  .object({
    reveal: z
      .string()
      .optional()
      .transform((raw) => (raw === undefined || raw === "" ? [] : raw.split(REVEAL_SEPARATOR)))
      .pipe(z.array(z.uuid()).max(WIDGET_LIMITS.perMember)),
  })
  .strict();

function layoutWire(views: readonly WidgetView[]) {
  return { data: views };
}

export interface WidgetRoutesDeps {
  readonly widgets: WidgetUseCases;
  readonly widgetData: WidgetDataUseCases;
  readonly caller: CallerPluginOptions;
}

/** The signed-in member's own home in one workspace. */
export function widgetRoutes(deps: WidgetRoutesDeps) {
  const { widgets, widgetData } = deps;
  return new Elysia()
    .onRequest(({ request }) => refuseOversizedBody(request, WIDGETS_BODY_CAP))
    .use(callerPlugin(deps.caller))
    .get(
      BASE,
      async ({ caller, params: { workspaceId } }) =>
        layoutWire(await widgets.listHomeWidgets(inWorkspace(caller, workspaceId))),
      { params: workspaceParams },
    )
    .get(
      `${BASE}/kinds`,
      async ({ caller, params: { workspaceId } }) =>
        widgets.listWidgetKinds(inWorkspace(caller, workspaceId)),
      { params: workspaceParams },
    )
    .get(
      `${BASE}/data`,
      async ({ caller, params: { workspaceId }, query }) => ({
        data: await widgetData.readHomeContent(
          inWorkspace(caller, workspaceId),
          new Set(query.reveal),
        ),
      }),
      { params: workspaceParams, query: contentQuery },
    )
    .post(
      BASE,
      async ({ caller, params: { workspaceId }, body }) =>
        layoutWire(await widgets.addHomeWidgets(inWorkspace(caller, workspaceId), body.widgets)),
      { params: workspaceParams, body: addBody },
    )
    .delete(
      BASE,
      async ({ caller, params: { workspaceId } }) =>
        layoutWire(await widgets.resetHome(inWorkspace(caller, workspaceId))),
      { params: workspaceParams },
    )
    .patch(
      `${BASE}/:widgetId`,
      async ({ caller, params: { workspaceId, widgetId }, body }) =>
        layoutWire(
          await widgets.arrangeHomeWidget(inWorkspace(caller, workspaceId), widgetId, body),
        ),
      { params: widgetParams, body: arrangeBody },
    )
    .delete(
      `${BASE}/:widgetId`,
      async ({ caller, params: { workspaceId, widgetId } }) =>
        layoutWire(await widgets.removeHomeWidget(inWorkspace(caller, workspaceId), widgetId)),
      { params: widgetParams },
    );
}
