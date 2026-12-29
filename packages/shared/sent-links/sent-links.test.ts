import { describe, expect, test } from "bun:test";
import {
  internalUrlFor,
  pageUrl,
  publishedLocation,
  publishedUrl,
  SENT_LINKS,
  type SentLinkKey,
} from "./index";

const WEB = "https://app.example.test";
const API = "https://api.example.test";
const TOKEN_QUERY = "?token=abc&callbackURL=%2F";

describe("sent links", () => {
  test("the magic link moves to its published path on the web origin", () => {
    const internal = `${API}/api/auth/magic-link/verify${TOKEN_QUERY}`;
    expect(publishedUrl("magicLinkVerify", internal, WEB)).toBe(
      `${WEB}/auth/sign-in-link${TOKEN_QUERY}`,
    );
  });

  test("the OAuth callback keeps its provider", () => {
    expect(publishedUrl("oauthCallback", "/api/auth/callback/google", WEB)).toBe(
      `${WEB}/auth/callback/google`,
    );
  });

  test("an unmapped key throws instead of sending the internal path", () => {
    const unmapped = "passwordReset";
    // @ts-expect-error the key is outside SENT_LINKS on purpose: the runtime refusal is under test.
    const key: SentLinkKey = unmapped;
    expect(() => publishedUrl(key, "/api/auth/reset-password/abc", WEB)).toThrow(
      'No published path for sent link "passwordReset".',
    );
    expect(() => pageUrl(key, WEB)).toThrow('No published path for sent link "passwordReset".');
  });

  test("control: a mapped key with a path it does not publish throws too", () => {
    expect(() => publishedUrl("magicLinkVerify", "/api/auth/reset-password/abc", WEB)).toThrow(
      "is not sent link",
    );
  });

  test("a page and a forwarded link cannot stand in for each other", () => {
    expect(() => publishedUrl("errorPage", "/auth/error", WEB)).toThrow("use pageUrl");
    expect(() => pageUrl("magicLinkVerify", WEB)).toThrow("is forwarded, not a page");
    expect(pageUrl("errorPage", WEB)).toBe(`${WEB}/auth/error`);
  });

  test("only a published path forwards to the api", () => {
    expect(internalUrlFor(`${WEB}/auth/sign-in-link${TOKEN_QUERY}`, API)).toBe(
      `${API}/api/auth/magic-link/verify${TOKEN_QUERY}`,
    );
    expect(internalUrlFor(`${WEB}/auth/reset-password/abc`, API)).toBeNull();
  });

  test("no published path is under the api mount", () => {
    const published = Object.values(SENT_LINKS).map((link) => link.published);
    expect(published.filter((path) => path.startsWith("/api/"))).toEqual([]);
  });

  test("file content moves to its published path with both ids, and forwards back", () => {
    const internal = `${API}/api/workspaces/ws_1/files/fil_2/content`;
    const published = publishedUrl("fileContent", internal, WEB);
    expect(published).toBe(`${WEB}/files/ws_1/fil_2`);
    expect(internalUrlFor(published, API)).toBe(internal);
  });

  test("the unsubscribe link keeps its token", () => {
    const internal = `${API}/api/notifications/unsubscribe?token=abc`;
    const published = publishedUrl("notifyUnsubscribe", internal, WEB);
    expect(published).toBe(`${WEB}/notifications/unsubscribe?token=abc`);
    expect(internalUrlFor(published, API)).toBe(internal);
  });

  test("the Telegram webhook is published on the web origin and forwards to the api", () => {
    const internal = `${API}/api/telegram/webhook`;
    const published = publishedUrl("telegramWebhook", internal, WEB);
    expect(published).toBe(`${WEB}/telegram/webhook`);
    expect(internalUrlFor(published, API)).toBe(internal);
  });

  test("a redirect on the api origin lands on the web origin; a foreign one passes through", () => {
    expect(publishedLocation(`${API}/api/auth/callback/google?code=1`, [API], WEB)).toBe(
      `${WEB}/auth/callback/google?code=1`,
    );
    expect(publishedLocation("https://accounts.google.com/o/oauth2", [API], WEB)).toBe(
      "https://accounts.google.com/o/oauth2",
    );
    expect(publishedLocation("//evil.example/path", [API], WEB)).toBe(`${WEB}/path`);
  });
});
