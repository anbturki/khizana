import { DATA_TRANSFER_LIMITS, TRANSFER_ID_PATTERN } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { workspaceParams } from "../../shared/http/workspace-params";
import { tooLarge } from "../application/transfer-errors";
import type { TransferUseCases } from "../application/transfer-use-cases";

const APP_ID_MAX_CHARS = 64;
const IMPORT_PATH_MARKER = "/imports/";
const POST_METHOD = "POST";
// The envelope around the items; the items themselves are capped by `maxBytes`.
const ENVELOPE_ALLOWANCE_BYTES = 1_024;

const transferParams = workspaceParams.extend({
  app: z.string().min(1).max(APP_ID_MAX_CHARS),
  transfer: z.string().regex(TRANSFER_ID_PATTERN),
});

export interface TransferRoutesDeps {
  readonly transfers: Pick<TransferUseCases, "exportData" | "importData">;
  readonly caller: CallerPluginOptions;
}

/** One app's data out and in as a versioned file; the file is checked in the use case, not here. */
export function transferRoutes(deps: TransferRoutesDeps) {
  const { transfers } = deps;
  return new Elysia({ prefix: "/api/workspaces/:workspaceId/data/:app" })
    .onRequest(({ request }) => {
      if (request.method !== POST_METHOD || !request.url.includes(IMPORT_PATH_MARKER)) return;
      const declared = Number(request.headers.get("content-length"));
      const limit = DATA_TRANSFER_LIMITS.maxBytes + ENVELOPE_ALLOWANCE_BYTES;
      if (!Number.isFinite(declared) || declared <= 0 || declared > limit) throw tooLarge();
    })
    .use(callerPlugin(deps.caller))
    .get(
      "/exports/:transfer",
      async ({ caller, params: { workspaceId, app, transfer } }) =>
        transfers.exportData(inWorkspace(caller, workspaceId), app, transfer),
      { params: transferParams },
    )
    .post(
      "/imports/:transfer",
      async ({ caller, params: { workspaceId, app, transfer }, body }) =>
        transfers.importData(inWorkspace(caller, workspaceId), app, transfer, body),
      { params: transferParams, body: z.unknown() },
    );
}
