import { describe, expect, test } from "bun:test";
import { ApiError } from "@anbase/query";
import { z } from "zod";
import { json, stubFetch } from "@/test/fetch-stub";
import { contractRequest } from "./contract-fetch";

const schema = z.object({ items: z.array(z.string()) });

describe("contract requests", () => {
  test("a matching body comes back as data, with the query and JSON body sent", async () => {
    const calls = stubFetch(() => json({ items: ["a"] }));
    const result = await contractRequest(schema, "/api/things", {
      method: "POST",
      body: { name: "x" },
      query: { cursor: "c1", limit: 5, empty: undefined },
    });
    expect(result).toEqual({ data: { items: ["a"] }, error: null });
    expect(calls[0]).toEqual({
      url: "http://localhost:3960/api/things?cursor=c1&limit=5",
      method: "POST",
      body: { name: "x" },
    });
  });

  test("a failed request comes back in the Eden error shape", async () => {
    stubFetch(() => json({ code: "not_found", message: "Not here." }, 404));
    const result = await contractRequest(schema, "/api/things");
    expect(result.data).toBeNull();
    expect(result.error).toEqual({
      status: 404,
      value: { code: "not_found", message: "Not here." },
    });
  });

  test("an empty success body is null", async () => {
    stubFetch(() => new Response(null, { status: 204 }));
    const result = await contractRequest(z.unknown(), "/api/things/1", { method: "DELETE" });
    expect(result).toEqual({ data: null, error: null });
  });

  test("a body that breaks the contract is an error, not silently wrong data", async () => {
    stubFetch(() => json({ data: ["a"] }));
    await expect(contractRequest(schema, "/api/things")).rejects.toBeInstanceOf(ApiError);
  });
});
