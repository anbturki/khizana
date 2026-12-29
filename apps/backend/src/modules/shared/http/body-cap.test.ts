import { describe, expect, test } from "bun:test";
import { type BodyCap, refuseOversizedBody } from "./body-cap";

class TooLarge extends Error {}

const CAP: BodyCap = { path: /^\/capped$/, maxBytes: 10, tooLarge: () => new TooLarge() };
const OVERSIZED = "x".repeat(CAP.maxBytes + 1);

function post(body: string, contentLength: string | null): Request {
  const request = new Request("http://localhost/capped", { method: "POST", body });
  if (contentLength === null) request.headers.delete("content-length");
  else request.headers.set("content-length", contentLength);
  return request;
}

describe("refuseOversizedBody", () => {
  test.each([
    ["a declared length over the cap", String(OVERSIZED.length)],
    ["a blank length", ""],
    ["a length that is not plain digits", " 1e0 "],
    ["no length at all", null],
  ])("refuses %s once the body passes the cap", async (_name, contentLength) => {
    await expect(refuseOversizedBody(post(OVERSIZED, contentLength), CAP)).rejects.toBeInstanceOf(
      TooLarge,
    );
  });

  test("lets a body within the cap through", async () => {
    await refuseOversizedBody(post("x", "1"), CAP);
  });
});
