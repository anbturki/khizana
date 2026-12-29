import { type HttpMethod, type OperationSpec, operationMountPattern } from "@khizana/host-sdk";
import { Elysia } from "elysia";
import { z } from "zod";
import {
  type Caller,
  type CallerPluginOptions,
  callerPlugin,
  inWorkspace,
} from "../../../shared/http/caller";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { MiniAppCatalog, RegisteredMiniApp } from "../../core/catalog-port";
import type { OperationUseCases } from "../../core/operation-use-cases";

export interface OperationRoutesDeps {
  readonly catalog: MiniAppCatalog;
  readonly operations: OperationUseCases;
  readonly caller: CallerPluginOptions;
}

const PARAM_PREFIX = ":";
const QUERY_METHOD = "GET" satisfies HttpMethod;

export class OperationInputShapeError extends Error {
  constructor(app: string, operationId: string) {
    super(`operation ${app}.${operationId} has an HTTP binding but no object input`);
    this.name = "OperationInputShapeError";
  }
}

function pathParamNames(path: string): readonly string[] {
  const params = path.split("/").filter((segment) => segment.startsWith(PARAM_PREFIX));
  return params.map((segment) => segment.slice(PARAM_PREFIX.length));
}

/**
 * The operation's one input schema, split by where each field travels: path params in `params`,
 * everything else in `query` for GET and in `body` otherwise. The two parts never share a key.
 * Sound because validation only admits a plain object input (no object-level refinements).
 */
function inputSlots(app: string, spec: OperationSpec, path: string) {
  const { input } = spec;
  if (!(input instanceof z.ZodObject)) throw new OperationInputShapeError(app, spec.id);
  const inPath = new Set(pathParamNames(path));
  const pathShape: Record<string, z.ZodType> = {};
  const payloadShape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(input.shape)) {
    const slot = inPath.has(key) ? pathShape : payloadShape;
    slot[key] = field;
  }
  return {
    params: z.intersection(workspaceParams, z.object(pathShape)),
    // An absent body or query is an empty object, so the operation's own defaults still apply.
    payload: z.object(payloadShape).prefault({}),
  };
}

function appRoutes(miniApp: RegisteredMiniApp, deps: OperationRoutesDeps) {
  const app = miniApp.manifest.id;
  const mount = new Elysia({ prefix: operationMountPattern(app) }).use(callerPlugin(deps.caller));
  for (const operation of miniApp.operations) {
    const { http, id: operationId } = operation.spec;
    if (http === undefined) continue;
    const { params, payload } = inputSlots(app, operation.spec, http.path);
    const invoke = (caller: Caller, workspaceId: string, input: unknown) =>
      deps.operations
        .invokeOperation(inWorkspace(caller, workspaceId), { app, operationId, input })
        .then((result) => result.output);

    if (http.method === QUERY_METHOD) {
      mount.route(
        http.method,
        http.path,
        ({ caller, params: { workspaceId, ...fromPath }, query }) =>
          invoke(caller, workspaceId, { ...query, ...fromPath }),
        { params, query: payload },
      );
      continue;
    }
    mount.route(
      http.method,
      http.path,
      ({ caller, params: { workspaceId, ...fromPath }, body }) =>
        invoke(caller, workspaceId, { ...body, ...fromPath }),
      { params, body: payload },
    );
  }
  return mount;
}

/** Every catalog app gets its routes, installed or not: the use case decides who reaches them. */
export function operationRoutes(deps: OperationRoutesDeps) {
  const routes = new Elysia();
  for (const miniApp of deps.catalog.list()) routes.use(appRoutes(miniApp, deps));
  return routes;
}
