import { describe, expect, test } from "bun:test";
import { ConfigError } from "@anbase/env";
import { TELEGRAM_API_ORIGIN } from "../modules/notify/adapters/telegram-bot-api";
import { runSetWebhook } from "./telegram-set-webhook";

const TOKEN = "987654:script-test-token";
const SECRET = "script_secret-0123456789";
const ENV = {
  TELEGRAM_BOT_TOKEN: TOKEN,
  TELEGRAM_WEBHOOK_SECRET: SECRET,
  WEB_APP_URL: "https://khizana.example.test/somewhere",
};

interface Sent {
  readonly url: string;
  readonly body: unknown;
}

function recorder(status = 200, answer: unknown = { ok: true, description: "Webhook was set" }) {
  const sent: Sent[] = [];
  const lines: string[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(answer), { status });
  };
  return { sent, lines, fetch, write: (line: string) => lines.push(line) };
}

describe("telegram-set-webhook", () => {
  test("a dry run prints the request and calls nothing", async () => {
    const r = recorder();
    const code = await runSetWebhook({ env: ENV, dryRun: true, fetch: r.fetch, write: r.write });

    expect(code).toBe(0);
    expect(r.sent).toEqual([]);
    expect(r.lines).toContain("url: https://khizana.example.test/telegram/webhook");
    expect(r.lines).toContain("allowed_updates: message");
    expect(r.lines).toContain("drop_pending_updates: false");
  });

  test("registers the published URL with the secret, messages only, keeping pending updates", async () => {
    const r = recorder();
    const code = await runSetWebhook({ env: ENV, dryRun: false, fetch: r.fetch, write: r.write });

    expect(code).toBe(0);
    expect(r.sent).toEqual([
      {
        url: `${TELEGRAM_API_ORIGIN}/bot${TOKEN}/setWebhook`,
        body: {
          url: "https://khizana.example.test/telegram/webhook",
          secret_token: SECRET,
          allowed_updates: ["message"],
          drop_pending_updates: false,
        },
      },
    ]);
  });

  test("no printed line carries the token or the secret", async () => {
    for (const dryRun of [true, false]) {
      const r = recorder();
      await runSetWebhook({ env: ENV, dryRun, fetch: r.fetch, write: r.write });
      for (const line of r.lines) {
        expect(line).not.toContain(TOKEN);
        expect(line).not.toContain(SECRET);
      }
    }
  });

  test("a refusal is a failing exit code", async () => {
    const r = recorder(400, { ok: false, description: "Bad Request: bad webhook" });
    expect(await runSetWebhook({ env: ENV, dryRun: false, fetch: r.fetch, write: r.write })).toBe(
      1,
    );
  });

  test.each([
    { ...ENV, WEB_APP_URL: "http://khizana.example.test" },
    { ...ENV, TELEGRAM_WEBHOOK_SECRET: "has spaces" },
    { ...ENV, TELEGRAM_BOT_TOKEN: "" },
  ])("refuses an environment Telegram would not accept", async (env) => {
    const r = recorder();
    const run = runSetWebhook({ env, dryRun: true, fetch: r.fetch, write: r.write });
    await expect(run).rejects.toBeInstanceOf(ConfigError);
  });
});
