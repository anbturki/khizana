import { afterEach, describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { createEmailPort } from "./index";

function capturingLogger() {
  const lines: string[] = [];
  const logger = createLogger({
    name: "test",
    destination: { write: (chunk: string) => lines.push(chunk) },
  });
  return { logger, lines };
}

describe("createEmailPort", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("selects the mailpit adapter and sends over fetch", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (url: URL) => {
      calls.push(String(url));
      return Response.json({ ID: "m1" });
    }) as unknown as typeof fetch;

    const { logger } = capturingLogger();
    const port = createEmailPort(
      {
        provider: "mailpit",
        config: { baseUrl: "http://localhost:8025", fromAddress: "noreply@example.com" },
      },
      logger,
    );

    await port.send({ to: "a@b.com", subject: "s", html: "<p></p>" });

    expect(calls).toEqual(["http://localhost:8025/api/v1/send"]);
  });

  test("selects the logging adapter and never calls fetch", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;

    const { logger, lines } = capturingLogger();
    const port = createEmailPort({ provider: "logging" }, logger);

    await port.send({ to: "a@b.com", subject: "s", html: "<p></p>" });

    expect(fetchCalled).toBe(false);
    expect(lines).toHaveLength(1);
  });
});
