import { ProviderFailureError, UnprocessableError } from "@anbase/errors";
import type { HttpMethod } from "@khizana/shared/host";
import type { z } from "zod";
import type { OperationHttpBinding, OperationSpec } from "./operation";

export interface OperationRequest {
  readonly method: HttpMethod;
  /** Host-relative path, query string included. */
  readonly path: string;
  readonly body: unknown;
}

export type OperationFetcher = (request: OperationRequest) => Promise<unknown>;

export type HttpOperationSpec<I extends z.ZodType, O extends z.ZodType> = OperationSpec<I, O> & {
  readonly http: OperationHttpBinding;
};

export type OperationCaller = <I extends z.ZodType, O extends z.ZodType>(
  spec: HttpOperationSpec<I, O>,
  input: z.input<I>,
) => Promise<z.infer<O>>;

type Fields = Record<string, unknown>;
type QueryValue = string | number | boolean;

const PARAM_PREFIX = ":";
const QUERY_METHOD: HttpMethod = "GET";

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isQueryValue(value: unknown): value is QueryValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function fillSegment(segment: string, fields: Fields): string {
  if (!segment.startsWith(PARAM_PREFIX)) return segment;
  const name = segment.slice(PARAM_PREFIX.length);
  const value = fields[name];
  if (!isQueryValue(value)) {
    throw new UnprocessableError([{ path: name, message: "A path parameter is required." }]);
  }
  return encodeURIComponent(String(value));
}

function fillPath(template: string, fields: Fields): { path: string; rest: Fields } {
  const segments = template.split("/");
  const params = new Set(
    segments
      .filter((segment) => segment.startsWith(PARAM_PREFIX))
      .map((segment) => segment.slice(PARAM_PREFIX.length)),
  );
  const path = segments.map((segment) => fillSegment(segment, fields)).join("/");
  const rest = Object.fromEntries(Object.entries(fields).filter(([name]) => !params.has(name)));
  return { path, rest };
}

function toQuery(fields: Fields): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) {
    const values: readonly unknown[] = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === undefined) continue;
      if (!isQueryValue(item)) {
        throw new UnprocessableError([
          { path: name, message: "A query value must be plain text." },
        ]);
      }
      query.append(name, String(item));
    }
  }
  const encoded = query.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

function toRequest(binding: OperationHttpBinding, mount: string, input: unknown): OperationRequest {
  const fields = isFields(input) ? input : {};
  const { path, rest } = fillPath(binding.path, fields);
  if (binding.method === QUERY_METHOD) {
    return { method: binding.method, path: `${mount}${path}${toQuery(rest)}`, body: undefined };
  }
  return { method: binding.method, path: `${mount}${path}`, body: rest };
}

const WORKSPACES_MOUNT = "/api/workspaces";
const APPS_SEGMENT = "apps";
export type OperationMountPattern =
  `${typeof WORKSPACES_MOUNT}/:${typeof WORKSPACE_PARAM}/${typeof APPS_SEGMENT}/${string}`;
/** The path parameter the host mounts every operation under. */
export const WORKSPACE_PARAM = "workspaceId";

export function operationMountPath(workspaceId: string, app: string): string {
  const workspace = encodeURIComponent(workspaceId);
  return `${WORKSPACES_MOUNT}/${workspace}/${APPS_SEGMENT}/${encodeURIComponent(app)}`;
}

/** The route pattern the host registers an app's operations under. */
export function operationMountPattern(app: string): OperationMountPattern {
  return `${WORKSPACES_MOUNT}/:${WORKSPACE_PARAM}/${APPS_SEGMENT}/${app}`;
}

export function createOperationClient(
  fetcher: OperationFetcher,
  workspaceId: string,
  app: string,
): OperationCaller {
  const mount = operationMountPath(workspaceId, app);
  return async (spec, input) => {
    const response = await fetcher(toRequest(spec.http, mount, input));
    const parsed = spec.output.safeParse(response);
    if (!parsed.success) throw new ProviderFailureError("The app answered in an unexpected shape.");
    return parsed.data;
  };
}
