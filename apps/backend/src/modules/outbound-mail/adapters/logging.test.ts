import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { loggingEmailAdapter } from "./logging";

function capturingLogger() {
  const lines: string[] = [];
  const logger = createLogger({
    name: "test",
    destination: { write: (chunk: string) => lines.push(chunk) },
  });
  return { logger, lines };
}

describe("loggingEmailAdapter", () => {
  test("logs to and subject, never the html body, and resolves", async () => {
    const { logger, lines } = capturingLogger();
    const port = loggingEmailAdapter(logger);

    await expect(
      port.send({
        to: "user@example.com",
        subject: "Your code",
        html: "<p>123456</p>",
      }),
    ).resolves.toEqual({
      messageId: null,
      accepted: ["user@example.com"],
      rejected: [],
    });

    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(entry.to).toBe("user@example.com");
    expect(entry.subject).toBe("Your code");
    expect(entry.html).toBeUndefined();
    expect(JSON.stringify(entry)).not.toContain("123456");
  });

  test("never throws", async () => {
    const { logger } = capturingLogger();
    const port = loggingEmailAdapter(logger);

    await expect(port.send({ to: "a@b.com", subject: "s", html: "<p></p>" })).resolves.toEqual({
      messageId: null,
      accepted: ["a@b.com"],
      rejected: [],
    });
  });

  test("never logs a text part, a reply-to or custom headers", async () => {
    const { logger, lines } = capturingLogger();

    await loggingEmailAdapter(logger).send({
      to: "user@example.com",
      subject: "Your code",
      html: "<p>123456</p>",
      text: "123456",
      replyTo: "support@example.com",
      headers: { "List-Unsubscribe": "<https://example.com/u>" },
    });

    const line = lines[0] ?? "";
    expect(line).not.toContain("123456");
    expect(line).not.toContain("support@example.com");
    expect(line).not.toContain("List-Unsubscribe");
  });
});
