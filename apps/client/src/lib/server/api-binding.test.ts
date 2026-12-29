import { describe, expect, mock, test } from "bun:test";
import { type ApiBinding, fetchApi } from "./api-binding";

const URL_OF_PAGE = new URL("https://khizana.test/api/me");

function binding(answer: () => Promise<Response>): ApiBinding {
  return { fetch: mock(answer) };
}

describe("fetchApi", () => {
  test("goes through the binding when there is one", async () => {
    const viaBinding = binding(async () => new Response("bound"));
    const response = await fetchApi(viaBinding, URL_OF_PAGE, {});
    expect(await response.text()).toBe("bound");
    expect(viaBinding.fetch).toHaveBeenCalledTimes(1);
  });

  test("a binding that throws falls back to the public URL", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = mock(async () => new Response("public")) as unknown as typeof fetch;
    try {
      const broken = binding(async () => {
        throw new Error("no such service");
      });
      expect(await (await fetchApi(broken, URL_OF_PAGE, {})).text()).toBe("public");
      expect(await (await fetchApi(null, URL_OF_PAGE, {})).text()).toBe("public");
    } finally {
      globalThis.fetch = original;
    }
  });

  test("an error answer from the binding is returned as it is", async () => {
    const failing = binding(async () => new Response(null, { status: 503 }));
    expect((await fetchApi(failing, URL_OF_PAGE, {})).status).toBe(503);
  });
});
