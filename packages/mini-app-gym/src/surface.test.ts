import { describe, expect, test } from "bun:test";
import { mcpToolName, type OperationSpec } from "@khizana/host-sdk";
import * as specs from "./spec";
import { createFakeHost } from "./testing/fake-host";
import * as transfers from "./transfer-spec";

const START = new Date("2026-11-09T09:00:00.000Z");
const TOOLS_PREFIX = "gym";

const EXPECTED_TOOLS = [
  "add_resource",
  "archive_exercise",
  "complete_item",
  "delete_exercise",
  "delete_machine",
  "delete_muscle_group",
  "delete_plan",
  "delete_session",
  "export_exercises",
  "export_machines",
  "export_plans",
  "finish_session",
  "get_exercise",
  "get_history",
  "get_plan",
  "get_today",
  "import_exercises",
  "import_machines",
  "import_plans",
  "list_exercises",
  "list_machines",
  "list_muscle_groups",
  "list_plans",
  "log_set",
  "remove_day",
  "remove_item",
  "remove_resource",
  "remove_set",
  "save_day",
  "save_exercise",
  "save_item",
  "save_machine",
  "save_muscle_group",
  "save_plan",
  "set_active_plan",
].map((id) => mcpToolName(TOOLS_PREFIX, id));

function isSpec(value: unknown): value is OperationSpec {
  return typeof value === "object" && value !== null && "id" in value && "input" in value;
}

describe("gym MCP surface", () => {
  test("every declared spec is bound to an operation, so every one is a tool", () => {
    const host = createFakeHost(START);
    const declared = Object.values({ ...specs, ...transfers })
      .filter(isSpec)
      .map((spec) => spec.id)
      .sort();
    const bound = host.app.operations.map((operation) => operation.spec.id).sort();
    expect(bound).toEqual(declared);
  });

  test("the tool list is exactly the expected one, so a removed tool is noticed", () => {
    const host = createFakeHost(START);
    const tools = host.app.operations
      .map((operation) => mcpToolName(host.app.manifest.mcp.toolsPrefix, operation.spec.id))
      .sort();
    expect(tools).toEqual(EXPECTED_TOOLS);
  });

  test("every operation is reachable over HTTP too, so the web and MCP share one set", () => {
    const host = createFakeHost(START);
    const without = host.app.operations.filter((operation) => operation.spec.http === undefined);
    expect(without.map((operation) => operation.spec.id)).toEqual([]);
  });
});
