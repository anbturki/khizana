import { HOST_LIMITS, type HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { FileUseCases } from "../../core/use-case-types";
import { contentHeaders } from "./content-headers";
import { readDeclaredBody } from "./read-body";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const APP_ID_MAX_CHARS = 64;
const FILE_ID_MAX_CHARS = 64;
const MIME_TYPE_MAX_CHARS = 255;
// The body is the file itself; the use case reads it only after every check has passed.
const RAW_BODY = "none";

const fileParams = workspaceParams.extend({ fileId: z.string().min(1).max(FILE_ID_MAX_CHARS) });
const uploadHeaders = z.object({
  "content-type": z.string().min(1).max(MIME_TYPE_MAX_CHARS),
  "content-length": z.coerce.number().int().nonnegative(),
});

function uploadQuery(limits: HostLimits) {
  return z.object({
    app: z.string().min(1).max(APP_ID_MAX_CHARS),
    name: z.string().min(1).max(limits.fileNameChars),
  });
}

export interface FileRoutesDeps {
  readonly files: FileUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function fileRoutes(deps: FileRoutesDeps) {
  const { files } = deps;
  const limits = deps.limits ?? HOST_LIMITS;

  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .post(
      "/files",
      async ({ caller, params: { workspaceId }, query, headers, request, set }) => {
        const byteSize = headers["content-length"];
        const file = await files.uploadFile(inWorkspace(caller, workspaceId), {
          app: query.app,
          name: query.name,
          mimeType: headers["content-type"],
          content: { byteSize, read: () => readDeclaredBody(request, byteSize) },
        });
        set.status = HTTP_CREATED;
        return file;
      },
      {
        params: workspaceParams,
        query: uploadQuery(limits),
        headers: uploadHeaders,
        parse: RAW_BODY,
      },
    )
    .get(
      "/files/:fileId",
      async ({ caller, params: { workspaceId, fileId } }) =>
        files.getFile(inWorkspace(caller, workspaceId), fileId),
      { params: fileParams },
    )
    .get(
      "/files/:fileId/content",
      async ({ caller, params: { workspaceId, fileId } }) => {
        const content = await files.readFile(inWorkspace(caller, workspaceId), fileId);
        return new Response(content.stream, { headers: contentHeaders(content.file) });
      },
      { params: fileParams },
    )
    .delete(
      "/files/:fileId",
      async ({ caller, params: { workspaceId, fileId }, set }) => {
        await files.deleteFile(inWorkspace(caller, workspaceId), fileId);
        set.status = HTTP_NO_CONTENT;
      },
      { params: fileParams },
    )
    .get(
      "/file_usage",
      async ({ caller, params: { workspaceId } }) =>
        files.fileUsage(inWorkspace(caller, workspaceId)),
      { params: workspaceParams },
    );
}
