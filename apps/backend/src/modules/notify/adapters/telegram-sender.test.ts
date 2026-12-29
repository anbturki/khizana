import { describe, expect, test } from "bun:test";
import { ProviderFailureError, RateLimitedError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import { permanentErrorCode } from "../../jobs/core/job-rules";
import type { OutboundMessage, Recipient } from "../core/channel-sender";
import { CONTRACT_MESSAGE, describeChannelSenderContract } from "../core/channel-sender.contract";
import {
  createRecordingTelegram,
  TEST_BOT_TOKEN,
  telegramErrorBody,
} from "../testing/recording-telegram";
import { TELEGRAM_API_ORIGIN } from "./telegram-bot-api";
import {
  createTelegramSender,
  renderTelegramText,
  TELEGRAM_APP_NAME_MAX_CHARS,
  TELEGRAM_PARSE_MODE,
  TELEGRAM_TEXT_MAX_CHARS,
  TELEGRAM_TITLE_MAX_CHARS,
  TRUNCATION_MARK,
  truncate,
} from "./telegram-sender";

const logger = createLogger({ name: "telegram-sender-test", level: "silent" });
const CHAT_ID = "100200300";
const INTERNAL_MOUNT = "/api/";
const TOO_MANY_REQUESTS = 429;
const BAD_REQUEST = 400;
const BAD_GATEWAY = 502;
const RETRY_AFTER_SECONDS = 7;

const reachable: Recipient = {
  userId: "user-1",
  name: "Sam",
  role: "editor",
  addresses: { email: "sam@example.test", telegram: CHAT_ID },
};
const unreachable: Recipient = {
  ...reachable,
  userId: "user-2",
  addresses: { email: "kim@example.test" },
};

function build() {
  const provider = createRecordingTelegram();
  const sender = createTelegramSender({ botToken: TEST_BOT_TOKEN, fetch: provider.fetch, logger });
  return { sender, provider };
}

const ENTITIES: Readonly<Record<string, string>> = {
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&amp;": "&",
};

/** The text a reader sees: tags dropped, entities decoded, as Telegram counts it. */
function visibleText(html: string): string {
  return html.replace(/<[^>]+>/g, "").replace(/&(lt|gt|quot|amp);/g, (e) => ENTITIES[e] ?? e);
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the send to throw.");
}

function instanceOf<T>(value: unknown, type: abstract new (...args: never[]) => T): T {
  if (!(value instanceof type)) throw new Error(`Expected a ${type.name}.`);
  return value;
}

function message(overrides: Partial<OutboundMessage>): OutboundMessage {
  return { ...CONTRACT_MESSAGE, ...overrides };
}

describeChannelSenderContract("telegram", () => ({ ...build(), reachable, unreachable }));

describe("telegram sender", () => {
  test("posts sendMessage to the member's chat as HTML with link previews off", async () => {
    const { sender, provider } = build();

    expect(await sender.send(CONTRACT_MESSAGE, reachable)).toBe("sent");

    const [request] = provider.requests;
    expect(request?.url).toBe(`${TELEGRAM_API_ORIGIN}/bot${TEST_BOT_TOKEN}/sendMessage`);
    expect(request?.body).toEqual({
      chat_id: CHAT_ID,
      text: renderTelegramText(CONTRACT_MESSAGE),
      parse_mode: TELEGRAM_PARSE_MODE,
      link_preview_options: { is_disabled: true },
    });
  });

  test("a member with no linked chat is no_address and nothing is requested", async () => {
    const { sender, provider } = build();
    expect(await sender.send(CONTRACT_MESSAGE, unreachable)).toBe("no_address");
    expect(provider.requests).toEqual([]);
  });

  test("a blocked bot (403) is rejected after one request, so it is never retried", async () => {
    const { sender, provider } = build();
    provider.rejectNext();

    expect(await sender.send(CONTRACT_MESSAGE, reachable)).toBe("rejected");
    expect(provider.requests).toHaveLength(1);
  });

  test("a refused request (400) is rejected", async () => {
    const { sender, provider } = build();
    provider.respondNext(BAD_REQUEST, telegramErrorBody(BAD_REQUEST));
    expect(await sender.send(CONTRACT_MESSAGE, reachable)).toBe("rejected");
  });

  test("flood control (429) throws a retryable error carrying retry_after", async () => {
    const { sender, provider } = build();
    const parameters = { retry_after: RETRY_AFTER_SECONDS };
    provider.respondNext(TOO_MANY_REQUESTS, telegramErrorBody(TOO_MANY_REQUESTS, parameters));

    const error = instanceOf(
      await rejection(sender.send(CONTRACT_MESSAGE, reachable)),
      RateLimitedError,
    );

    expect(error.retryAfterMs).toBe(RETRY_AFTER_SECONDS * 1_000);
    expect(permanentErrorCode(error)).toBeNull();
  });

  test("flood control without retry_after still throws a retryable error", async () => {
    const { sender, provider } = build();
    provider.respondNext(TOO_MANY_REQUESTS, telegramErrorBody(TOO_MANY_REQUESTS));

    const error = instanceOf(
      await rejection(sender.send(CONTRACT_MESSAGE, reachable)),
      RateLimitedError,
    );

    expect(error.retryAfterMs).toBeUndefined();
  });

  test.each([
    500,
    BAD_GATEWAY,
    503,
  ])("a %p from Telegram throws a retryable error", async (status) => {
    const { sender, provider } = build();
    provider.respondNext(status, telegramErrorBody(status));

    const error = instanceOf(
      await rejection(sender.send(CONTRACT_MESSAGE, reachable)),
      ProviderFailureError,
    );

    expect(permanentErrorCode(error)).toBeNull();
  });

  test("a network failure throws a retryable error that does not repeat the bot token", async () => {
    const { sender, provider } = build();
    provider.throwNext(new TypeError(`fetch failed: ${TELEGRAM_API_ORIGIN}/bot${TEST_BOT_TOKEN}`));

    const error = instanceOf(
      await rejection(sender.send(CONTRACT_MESSAGE, reachable)),
      ProviderFailureError,
    );

    expect(permanentErrorCode(error)).toBeNull();
    expect(error.message).not.toContain(TEST_BOT_TOKEN);
    expect(error.cause).toBeUndefined();
  });
});

describe("telegram text", () => {
  test("escapes an app's markup so only the host's own tags are parsed", () => {
    const text = renderTelegramText(
      message({ appName: "<b>A&B</b>", title: "1 < 2", body: '<a href="x">y</a>' }),
    );

    expect(text).toContain("&lt;b&gt;A&amp;B&lt;/b&gt;");
    expect(text).toContain("<b>1 &lt; 2</b>");
    expect(text).toContain('&lt;a href="x"&gt;y&lt;/a&gt;');
    expect(text).not.toContain("<b>A");
  });

  test("links go to the published pages, quoted safely, and never name the internal mount", () => {
    const openUrl = 'https://khizana.test/?a=1&b="2"';
    const text = renderTelegramText(message({ openUrl }));

    expect(text).toContain(
      '<a href="https://khizana.test/?a=1&amp;b=&quot;2&quot;">Open Khizana</a>',
    );
    expect(text).toContain(
      `<a href="${CONTRACT_MESSAGE.unsubscribeUrl}">Stop messages from Fixture</a>`,
    );
    expect(text).not.toContain(INTERNAL_MOUNT);
  });

  test("a short message is sent whole, with no body block when the body is empty", () => {
    expect(visibleText(renderTelegramText(CONTRACT_MESSAGE))).toBe(
      [
        "Fixture",
        "Your report is ready",
        "",
        "It covers last week.",
        "",
        "Open Khizana",
        "Stop messages from Fixture",
      ].join("\n"),
    );
    expect(visibleText(renderTelegramText(message({ body: "" })))).toBe(
      ["Fixture", "Your report is ready", "", "Open Khizana", "Stop messages from Fixture"].join(
        "\n",
      ),
    );
  });

  test("an oversized body is cut so the visible text is exactly the limit", () => {
    const body = "&".repeat(TELEGRAM_TEXT_MAX_CHARS * 2);
    const text = renderTelegramText(message({ body }));
    const visible = visibleText(text);

    expect(visible).toHaveLength(TELEGRAM_TEXT_MAX_CHARS);
    expect(visible).toContain(`&${TRUNCATION_MARK}\n\nOpen Khizana`);
    expect(renderTelegramText(message({ body }))).toBe(text);
  });

  test("the app name and title are capped so the links always fit", () => {
    const appName = "a".repeat(TELEGRAM_APP_NAME_MAX_CHARS + 10);
    const title = "t".repeat(TELEGRAM_TITLE_MAX_CHARS + 10);
    const lines = visibleText(renderTelegramText(message({ appName, title }))).split("\n");

    expect(lines[0]).toHaveLength(TELEGRAM_APP_NAME_MAX_CHARS);
    expect(lines[1]).toHaveLength(TELEGRAM_TITLE_MAX_CHARS);
    expect(lines.at(-2)).toBe("Open Khizana");
  });

  test("truncation never splits a surrogate pair", () => {
    const cut = truncate(`ab${"😀".repeat(3)}`, 6);

    expect(cut).toBe(`ab${TRUNCATION_MARK}`);
    expect(truncate("😀😀😀", 5)).toBe(`😀${TRUNCATION_MARK}`);
    expect(truncate("short", 5)).toBe("short");
  });
});
