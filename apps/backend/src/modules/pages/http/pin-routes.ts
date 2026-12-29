import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { workspaceParams } from "../../shared/http/workspace-params";
import type { SpaceView } from "../application/page-deps";
import type { SpaceUseCases } from "../application/space-use-cases";
import { BASE, spaceWire } from "./wire";

const MAX_PINS_PER_ORDER = 200;
const pinParams = workspaceParams.extend({ spaceId: z.uuid() });
const reorderBody = z.object({ spaceIds: z.array(z.uuid()).max(MAX_PINS_PER_ORDER) }).strict();

function pinsWire(views: readonly SpaceView[]) {
  return { data: views.map(spaceWire) };
}

export interface PinRoutesDeps {
  readonly spaces: Pick<SpaceUseCases, "listPins" | "pinSpace" | "unpinSpace" | "reorderPins">;
  readonly caller: CallerPluginOptions;
}

/** The signed-in member's own pinned spaces in one workspace. */
export function pinRoutes(deps: PinRoutesDeps) {
  const { spaces } = deps;
  return new Elysia()
    .use(callerPlugin(deps.caller))
    .get(
      `${BASE}/space-pins`,
      async ({ caller, params: { workspaceId } }) =>
        pinsWire(await spaces.listPins(inWorkspace(caller, workspaceId))),
      { params: workspaceParams },
    )
    .put(
      `${BASE}/space-pins`,
      async ({ caller, params: { workspaceId }, body }) =>
        pinsWire(await spaces.reorderPins(inWorkspace(caller, workspaceId), body.spaceIds)),
      { params: workspaceParams, body: reorderBody },
    )
    .put(
      `${BASE}/space-pins/:spaceId`,
      async ({ caller, params: { workspaceId, spaceId } }) =>
        pinsWire(await spaces.pinSpace(inWorkspace(caller, workspaceId), spaceId)),
      { params: pinParams },
    )
    .delete(
      `${BASE}/space-pins/:spaceId`,
      async ({ caller, params: { workspaceId, spaceId } }) =>
        pinsWire(await spaces.unpinSpace(inWorkspace(caller, workspaceId), spaceId)),
      { params: pinParams },
    );
}
