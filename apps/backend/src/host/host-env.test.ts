import { describe, expect, test } from "bun:test";
import { ConfigError } from "@anbase/env";
import { loadHostEnv } from "./host-env";

const KEY = Buffer.from(new Uint8Array(32).fill(7)).toString("base64");
const AUDIT_KEY = Buffer.from(new Uint8Array(32).fill(9)).toString("base64");
const UNSUBSCRIBE_KEY = Buffer.from(new Uint8Array(32).fill(11)).toString("base64");
const WEB_APP_URL = "http://localhost:3960";
const KEYS = {
  PAGE_CURSOR_KEY: KEY,
  AUDIT_CURSOR_KEY: AUDIT_KEY,
  NOTIFY_UNSUBSCRIBE_KEY: UNSUBSCRIBE_KEY,
  WEB_APP_URL,
};

describe("loadHostEnv", () => {
  test("an unset app list runs no app", () => {
    expect(loadHostEnv(KEYS).miniApps).toEqual([]);
  });

  test("reads a comma list of first-party apps", () => {
    const env = loadHostEnv({ HOST_MINI_APPS: " fixture , ", ...KEYS });
    expect(env).toEqual({
      miniApps: ["fixture"],
      pageCursorKey: KEY,
      auditCursorKey: AUDIT_KEY,
      webAppUrl: WEB_APP_URL,
      notifyUnsubscribeKey: UNSUBSCRIBE_KEY,
      telegramBotToken: undefined,
      telegramWebhookSecret: undefined,
      anthropicApiKey: undefined,
      aiJudgeModel: undefined,
      aiJudgeDailySpendCapMicroUsd: 1_000_000,
      aiJudgeGlobalDailySpendCapMicroUsd: 20_000_000,
      emailDomains: [],
      emailAppDailyBudget: 200,
      signInMailDomain: undefined,
      mailProvisioner: undefined,
      mailReservedDomains: [],
      push: undefined,
    });
  });

  test("the AI judge key, model and daily cap are read, and a blank key is unset", () => {
    const env = loadHostEnv({
      ...KEYS,
      ANTHROPIC_API_KEY: "sk-test",
      AI_JUDGE_ANTHROPIC_MODEL: "claude-sonnet-5-5",
      AI_JUDGE_DAILY_SPEND_CAP_MICRO_USD: "250000",
    });
    expect(env.anthropicApiKey).toBe("sk-test");
    expect(env.aiJudgeModel).toBe("claude-sonnet-5-5");
    expect(env.aiJudgeDailySpendCapMicroUsd).toBe(250_000);
    expect(loadHostEnv({ ...KEYS, ANTHROPIC_API_KEY: "" }).anthropicApiKey).toBeUndefined();
  });

  test.each([undefined, ""])("a Telegram bot token of %p is unset", (token) => {
    expect(loadHostEnv({ ...KEYS, TELEGRAM_BOT_TOKEN: token }).telegramBotToken).toBeUndefined();
  });

  test("reads the Telegram bot token", () => {
    const token = "123456:abc-DEF";
    expect(loadHostEnv({ ...KEYS, TELEGRAM_BOT_TOKEN: token }).telegramBotToken).toBe(token);
  });

  test.each([undefined, ""])("a webhook secret of %p is unset", (secret) => {
    const env = loadHostEnv({ ...KEYS, TELEGRAM_WEBHOOK_SECRET: secret });
    expect(env.telegramWebhookSecret).toBeUndefined();
  });

  test("reads a webhook secret of Telegram's alphabet", () => {
    const secret = "Abc_123-xyz";
    const env = loadHostEnv({ ...KEYS, TELEGRAM_WEBHOOK_SECRET: secret });
    expect(env.telegramWebhookSecret).toBe(secret);
  });

  test.each(["has space", "a+b", "x".repeat(257)])("refuses webhook secret %p", (secret) => {
    expect(() => loadHostEnv({ ...KEYS, TELEGRAM_WEBHOOK_SECRET: secret })).toThrow(ConfigError);
  });

  test("blank mail settings are unset and take their defaults", () => {
    const env = loadHostEnv({ ...KEYS, EMAIL_DOMAINS: "", EMAIL_APP_DAILY_BUDGET: "" });
    expect(env.emailDomains).toEqual([]);
    expect(env.emailAppDailyBudget).toBe(200);
  });

  test("the sign-in sender's domain is never an app mail domain", () => {
    const domains = JSON.stringify([{ name: "Mail.Example.com", workspaceId: "ws-1" }]);
    const withDomains = { ...KEYS, EMAIL_DOMAINS: domains };
    expect(loadHostEnv(withDomains).emailDomains).toEqual([
      { name: "mail.example.com", workspaceId: "ws-1" },
    ]);
    const signIn = { ...withDomains, EMAIL_FROM_ADDRESS: "login@mail.example.com" };
    expect(() => loadHostEnv(signIn)).toThrow(ConfigError);
  });

  test("an unknown app fails at start", () => {
    expect(() => loadHostEnv({ HOST_MINI_APPS: "fixture,ledger", ...KEYS })).toThrow(ConfigError);
  });

  test.each([
    undefined,
    "",
    "short",
    Buffer.from("x".repeat(31)).toString("base64"),
  ])("refuses secret key %p", (key) => {
    expect(() => loadHostEnv({ ...KEYS, PAGE_CURSOR_KEY: key })).toThrow(ConfigError);
    expect(() => loadHostEnv({ ...KEYS, AUDIT_CURSOR_KEY: key })).toThrow(ConfigError);
    expect(() => loadHostEnv({ ...KEYS, NOTIFY_UNSUBSCRIBE_KEY: key })).toThrow(ConfigError);
  });

  test.each([undefined, "", "not a url"])("refuses web app URL %p", (url) => {
    expect(() => loadHostEnv({ ...KEYS, WEB_APP_URL: url })).toThrow(ConfigError);
  });
});
