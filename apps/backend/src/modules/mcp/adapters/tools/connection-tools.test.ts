import { describe, expect, mock, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { McpConnectionUseCases } from "../../core/connection-use-cases";
import {
  errorMessageOf,
  outputOf,
  TOOL_TEST_CONNECTION,
  toolGateway,
} from "../../testing/tool-gateway";
import { CONNECTION_TOOL_NAMES, createConnectionTools } from "./connection-tools";

const OTHER = "6f1d2c8e-0b8a-4c51-9a4e-3f0e2a7b9c11";

function fakeConnections() {
  return {
    listConnections: mock<McpConnectionUseCases["listConnections"]>(async () => [
      {
        id: TOOL_TEST_CONNECTION,
        kind: "api_key",
        name: "This agent",
        scopes: ["read", "write"],
        miniApps: null,
        createdAt: "2026-09-01T00:00:00.000Z",
        lastUsedAt: "2026-09-28T00:00:00.000Z",
      },
      {
        id: OTHER,
        kind: "api_key",
        name: "Old agent",
        scopes: ["read"],
        miniApps: ["fixture"],
        createdAt: "2026-08-01T00:00:00.000Z",
      },
    ]),
    revokeConnection: mock<McpConnectionUseCases["revokeConnection"]>(async () => undefined),
  };
}

function gatewayFor(connections = fakeConnections()) {
  return toolGateway(createConnectionTools({ connections }), { role: "viewer" });
}

describe("platform_list_connections", () => {
  test("marks the connection in use and never returns a key", async () => {
    const output = outputOf(await gatewayFor().call(CONNECTION_TOOL_NAMES.list, {}));
    expect(output).toEqual({
      items: [
        expect.objectContaining({ id: TOOL_TEST_CONNECTION, current: true }),
        expect.objectContaining({ id: OTHER, current: false, lastUsedAt: null }),
      ],
    });
    expect(JSON.stringify(output)).not.toContain("khizana_");
  });
});

describe("platform_revoke_connection", () => {
  test("is destructive and needs confirm: true before the use case runs", async () => {
    const connections = fakeConnections();
    const gateway = gatewayFor(connections);
    const listed = await gateway.listed();
    const revoke = listed.find((tool) => tool.name === CONNECTION_TOOL_NAMES.revoke);
    expect(revoke?.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false });

    const unconfirmed = await gateway.call(CONNECTION_TOOL_NAMES.revoke, { connectionId: OTHER });
    expect(errorMessageOf(unconfirmed)).toContain("confirm");
    expect(connections.revokeConnection).not.toHaveBeenCalled();

    const args = { connectionId: OTHER, confirm: true };
    expect(outputOf(await gateway.call(CONNECTION_TOOL_NAMES.revoke, args))).toEqual({
      connectionId: OTHER,
      revoked: true,
    });
    expect(connections.revokeConnection.mock.calls[0]?.[1]).toEqual({ connectionId: OTHER });
  });

  test("the use case's not found reaches the caller as it is", async () => {
    const connections = fakeConnections();
    connections.revokeConnection.mockImplementation(async () => {
      throw new NotFoundError();
    });
    const args = { connectionId: OTHER, confirm: true };
    const message = errorMessageOf(
      await gatewayFor(connections).call(CONNECTION_TOOL_NAMES.revoke, args),
    );
    expect(message).toMatch(/not found/i);
  });
});
