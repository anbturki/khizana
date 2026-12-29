import type { HostPermission } from "@khizana/shared/host";
import { z } from "zod";
import { WORKSPACE_PARAM } from "../client";
import type { MiniApp } from "../mini-app";
import { mcpToolName, type Operation, type OperationSpec } from "../operation";
import { findDuplicates, type IssueList } from "./issues";

const OPERATION_ID_PATTERN = /^[a-z]+(_[a-z0-9]+)+$/;
const STATIC_SEGMENT_PATTERN = /^[a-z][a-z0-9_]*$/;
const PARAM_SEGMENT_PATTERN = /^:[a-z][a-zA-Z0-9]*$/;
const MAX_PATH_PARAMS = 1;
/** The host mounts every operation under the workspace parameter, so an operation cannot reuse it. */
const RESERVED_PATH_PARAMS = [WORKSPACE_PARAM] as const;
export const MCP_TOOL_NAME_MAX_CHARS = 64;
// core.telegram.org/bots/api#botcommand: 1-32 lowercase letters, digits and underscores.
const TELEGRAM_COMMAND_PATTERN = /^[a-z0-9_]{1,32}$/;
const TELEGRAM_DESCRIPTION_MAX_CHARS = 256;
const CONFIRM_FIELD = "confirm";

function hasConfirmTrue(input: z.ZodType): boolean {
  if (!(input instanceof z.ZodObject)) return false;
  const confirm = input.shape[CONFIRM_FIELD];
  if (!(confirm instanceof z.ZodLiteral)) return false;
  return confirm.values.size === 1 && confirm.values.has(true);
}

function isReservedParam(name: string): boolean {
  return RESERVED_PATH_PARAMS.some((reserved) => reserved === name);
}

function checkPath(path: string, at: string, issues: IssueList): void {
  const segments = path.slice(1).split("/");
  const params = segments.filter((segment) => PARAM_SEGMENT_PATTERN.test(segment));
  const malformed = segments.filter(
    (segment) => !STATIC_SEGMENT_PATTERN.test(segment) && !PARAM_SEGMENT_PATTERN.test(segment),
  );
  if (malformed.length) {
    issues.add(
      at,
      `Path segments must be snake_case words or one :param, got ${malformed.join(", ")}.`,
    );
  }
  if (params.length > MAX_PATH_PARAMS) {
    issues.add(at, `An operation path takes at most ${MAX_PATH_PARAMS} parameter.`);
  }
  const reserved = params.filter((param) => isReservedParam(param.slice(1)));
  if (reserved.length) {
    issues.add(at, `Path parameter ${reserved.join(", ")} is reserved by the host.`);
  }
}

function checkTelegram(
  operation: Operation<HostPermission, HostPermission>,
  at: string,
  issues: IssueList,
): void {
  const binding = operation.spec.telegram;
  if (binding === undefined) return;
  if (!TELEGRAM_COMMAND_PATTERN.test(binding.command)) {
    issues.add(`${at}.command`, "A command is 1 to 32 lowercase letters, digits or underscores.");
  }
  const description = binding.description.trim();
  const descriptionFits =
    description !== "" && description.length <= TELEGRAM_DESCRIPTION_MAX_CHARS;
  if (!descriptionFits) {
    issues.add(
      `${at}.description`,
      `A command description is 1 to ${TELEGRAM_DESCRIPTION_MAX_CHARS} characters.`,
    );
  }
  const hasAdapters =
    operation.parseTelegram !== undefined && operation.formatTelegram !== undefined;
  if (!hasAdapters) {
    issues.add(at, "An operation with a command needs parseTelegram and formatTelegram.");
  }
}

function pathParams(path: string): readonly string[] {
  const segments = path.slice(1).split("/");
  return segments.filter((segment) => PARAM_SEGMENT_PATTERN.test(segment)).map((p) => p.slice(1));
}

// The host carries path params and the rest of the input in different parts of the request, so
// the input must split cleanly by field: a plain object, with every path param one of its fields.
function checkHttpInput(spec: OperationSpec, path: string, at: string, issues: IssueList): void {
  const { input } = spec;
  const plainObject = input instanceof z.ZodObject && !input.def.checks?.length;
  if (!plainObject) {
    issues.add(`${at}.input`, "An operation with an HTTP route takes a plain object input.");
    return;
  }
  const missing = pathParams(path).filter((param) => !Object.hasOwn(input.shape, param));
  if (missing.length) {
    issues.add(`${at}.http.path`, `Path parameter ${missing.join(", ")} is not an input field.`);
  }
}

function checkSpec(spec: OperationSpec, toolsPrefix: string, at: string, issues: IssueList): void {
  if (!OPERATION_ID_PATTERN.test(spec.id)) {
    issues.add(`${at}.id`, "An operation id is snake_case verb_noun, such as list_items.");
  }
  if (mcpToolName(toolsPrefix, spec.id).length > MCP_TOOL_NAME_MAX_CHARS) {
    issues.add(`${at}.id`, `The tool name is longer than ${MCP_TOOL_NAME_MAX_CHARS} characters.`);
  }
  if (spec.destructive && !hasConfirmTrue(spec.input)) {
    issues.add(`${at}.input`, "A destructive operation's input must require confirm: true.");
  }
  if (spec.http === undefined) return;
  checkPath(spec.http.path, `${at}.http.path`, issues);
  checkHttpInput(spec, spec.http.path, at, issues);
}

function httpRouteKey(spec: OperationSpec): string | null {
  if (spec.http === undefined) return null;
  return `${spec.http.method} ${spec.http.path}`;
}

export function checkOperations(app: MiniApp, issues: IssueList): void {
  const { id, mcp } = app.manifest;
  for (const operation of app.operations) {
    const at = `${id}.operations.${operation.spec.id}`;
    checkSpec(operation.spec, mcp.toolsPrefix, at, issues);
    checkTelegram(operation, `${at}.telegram`, issues);
  }

  const ids = app.operations.map((operation) => operation.spec.id);
  for (const duplicate of findDuplicates(ids)) {
    issues.add(`${id}.operations`, `Operation id ${duplicate} is declared more than once.`);
  }
  const routes = app.operations.map((operation) => httpRouteKey(operation.spec));
  const declaredRoutes = routes.filter((route): route is string => route !== null);
  for (const duplicate of findDuplicates(declaredRoutes)) {
    issues.add(`${id}.operations`, `Route ${duplicate} is declared more than once.`);
  }
}
