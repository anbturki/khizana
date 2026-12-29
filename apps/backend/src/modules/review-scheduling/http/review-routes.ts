import { REVIEW_GRADES, REVIEW_ITEM_PATTERN, REVIEW_LIMITS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { workspaceParams } from "../../shared/http/workspace-params";
import type { ReviewState, ReviewUseCases } from "../application/review-use-cases";

const HTTP_NO_CONTENT = 204;
const APP_ID_MAX_CHARS = 64;

const appParams = workspaceParams.extend({ app: z.string().min(1).max(APP_ID_MAX_CHARS) });
const itemParams = appParams.extend({
  itemKind: z.string().regex(REVIEW_ITEM_PATTERN),
  itemId: z.string().regex(REVIEW_ITEM_PATTERN),
});
const recordBody = z
  .object({
    itemKind: z.string().regex(REVIEW_ITEM_PATTERN),
    itemId: z.string().regex(REVIEW_ITEM_PATTERN),
    grade: z.enum(REVIEW_GRADES),
  })
  .strict();
const dueQuery = z.object({
  limit: z.coerce.number().int().min(1).max(REVIEW_LIMITS.dueMaxPageSize).optional(),
});

function toWire(state: ReviewState) {
  return { ...state, dueAt: state.dueAt.toISOString() };
}

export interface ReviewRoutesDeps {
  readonly reviews: Pick<ReviewUseCases, "record" | "due" | "forget" | "reset">;
  readonly caller: CallerPluginOptions;
}

/** The signed-in member's own scheduling state for one app's items. */
export function reviewRoutes(deps: ReviewRoutesDeps) {
  const { reviews } = deps;
  return new Elysia({ prefix: "/api/workspaces/:workspaceId/review/:app" })
    .use(callerPlugin(deps.caller))
    .get(
      "/due",
      async ({ caller, params: { workspaceId, app }, query }) => ({
        data: (await reviews.due(inWorkspace(caller, workspaceId), app, query.limit)).map(toWire),
      }),
      { params: appParams, query: dueQuery },
    )
    .post(
      "/ratings",
      async ({ caller, params: { workspaceId, app }, body }) => {
        const { grade, ...item } = body;
        return toWire(await reviews.record(inWorkspace(caller, workspaceId), app, item, grade));
      },
      { params: appParams, body: recordBody },
    )
    .delete(
      "/items/:itemKind/:itemId",
      async ({ caller, params: { workspaceId, app, itemKind, itemId }, set }) => {
        await reviews.forget(inWorkspace(caller, workspaceId), app, { itemKind, itemId });
        set.status = HTTP_NO_CONTENT;
      },
      { params: itemParams },
    )
    .delete(
      "",
      async ({ caller, params: { workspaceId, app } }) => ({
        removed: await reviews.reset(inWorkspace(caller, workspaceId), app),
      }),
      { params: appParams },
    );
}
