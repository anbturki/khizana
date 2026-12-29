import { describe, expect, test } from "bun:test";
import { ProviderFailureError, UnprocessableError } from "@anbase/errors";
import { z } from "zod";
import { createOperationClient, type OperationRequest } from "./client";
import { defineOperationSpec } from "./operation";

const listItems = defineOperationSpec({
  id: "list_items",
  title: "List items",
  description: "Lists items.",
  access: "read",
  destructive: false,
  input: z.object({ tag: z.array(z.string()).optional(), limit: z.number().optional() }),
  output: z.object({ count: z.number() }),
  http: { method: "GET", path: "/items" },
});

const renameItem = defineOperationSpec({
  id: "rename_item",
  title: "Rename item",
  description: "Renames an item.",
  access: "write",
  destructive: false,
  input: z.object({ itemId: z.string(), name: z.string() }),
  output: z.object({ name: z.string() }),
  http: { method: "PATCH", path: "/items/:itemId" },
});

function recordingClient(response: unknown) {
  const requests: OperationRequest[] = [];
  const call = createOperationClient(
    async (request) => {
      requests.push(request);
      return response;
    },
    "ws 1",
    "sample",
  );
  return { call, requests };
}

describe("createOperationClient", () => {
  test("a GET sends its input as the query", async () => {
    const { call, requests } = recordingClient({ count: 2 });
    const output = await call(listItems, { tag: ["a", "b"], limit: 5 });
    expect(output).toEqual({ count: 2 });
    expect(requests).toEqual([
      {
        method: "GET",
        path: "/api/workspaces/ws%201/apps/sample/items?tag=a&tag=b&limit=5",
        body: undefined,
      },
    ]);
  });

  test("a GET with no input has no query string", async () => {
    const { call, requests } = recordingClient({ count: 0 });
    await call(listItems, {});
    expect(requests[0]?.path).toBe("/api/workspaces/ws%201/apps/sample/items");
  });

  test("a path parameter moves from the body into the path, encoded", async () => {
    const { call, requests } = recordingClient({ name: "New" });
    await call(renameItem, { itemId: "a/b", name: "New" });
    expect(requests).toEqual([
      {
        method: "PATCH",
        path: "/api/workspaces/ws%201/apps/sample/items/a%2Fb",
        body: { name: "New" },
      },
    ]);
  });

  test("a missing path parameter is rejected before any request", async () => {
    const { call, requests } = recordingClient({ name: "New" });
    const missing = defineOperationSpec({ ...renameItem, input: z.object({ name: z.string() }) });
    await expect(call(missing, { name: "New" })).rejects.toBeInstanceOf(UnprocessableError);
    expect(requests).toEqual([]);
  });

  test("an answer that does not match the output schema is rejected", async () => {
    const { call } = recordingClient({ count: "two" });
    await expect(call(listItems, {})).rejects.toBeInstanceOf(ProviderFailureError);
  });

  test("input and binding are checked at compile time", () => {
    const { call } = recordingClient({});
    const unbound = defineOperationSpec({ ...renameItem, http: undefined });
    // @ts-expect-error: only operations bound to HTTP can be called from the client.
    const callUnbound = () => call(unbound, { itemId: "1", name: "New" });
    // @ts-expect-error: itemId is a string in the input schema.
    const callMistyped = () => call(renameItem, { itemId: 1, name: "New" });
    expect([callUnbound, callMistyped]).toHaveLength(2);
  });

  test("an object in a GET query is rejected", async () => {
    const nested = defineOperationSpec({ ...listItems, input: z.object({ filter: z.object({}) }) });
    const { call } = recordingClient({ count: 0 });
    await expect(call(nested, { filter: {} })).rejects.toBeInstanceOf(UnprocessableError);
  });
});
