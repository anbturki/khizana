import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { memoryRateLimiter } from "@anbase/rate-limit";
import { TELEGRAM_LINK_ERROR_CODES, TELEGRAM_LINK_LIMITS } from "@khizana/shared/host";
import { TELEGRAM_LINK_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { createRandomLinkCodes } from "../../identity-links/adapters/random-link-codes";
import { createMemoryTelegramLinks } from "../../identity-links/testing/memory-telegram-links";
import { CHATS } from "../../identity-links/testing/telegram-link-harness";
import {
  createRateWindowSeenUpdates,
  SEEN_UPDATE_WINDOW,
} from "../adapters/rate-window-seen-updates";
import {
  createFakeOperationCommands,
  createMemoryChatAccounts,
  createRecordingReplies,
} from "../testing/bot-fakes";
import {
  ACCOUNTS,
  BOT_REQUEST_ID,
  type BotHarness,
  createBotHarness,
  DISPLAY_NAMES,
  type MessageOptions,
} from "../testing/bot-harness";
import { BOT_REPLIES, LINK_REFUSAL_REPLIES } from "./bot-replies";
import { createTelegramCommandRouter, UPDATE_OUTCOMES } from "./command-router";
import { COMMAND_RUN_KINDS } from "./operation-commands";

const NON_PRIVATE_CHAT_TYPES = ["group", "supergroup", "channel", "secret_room"];
const SETTINGS = "Settings, Integrations";

interface LogLine {
  readonly msg: string;
  readonly updateId?: number;
  readonly chatType?: string;
  readonly command?: string;
  readonly outcome?: string;
  readonly reason?: string;
  readonly replied?: boolean;
  readonly kind?: string;
}

function logLines(h: BotHarness): LogLine[] {
  return h.logLines.map((line) => JSON.parse(line));
}

function handledLines(h: BotHarness): LogLine[] {
  return logLines(h).filter((line) => line.msg === "telegram update handled");
}

function lastReply(h: BotHarness): string {
  const reply = h.replies.sent.at(-1);
  if (reply === undefined) throw new Error("expected a reply");
  return reply.text;
}

function refusal(code: string): string {
  const reply = LINK_REFUSAL_REPLIES.get(code);
  if (reply === undefined) throw new Error(`no reply for ${code}`);
  return reply;
}

async function send(h: BotHarness, text: string | null, options: MessageOptions = {}) {
  await h.router.handleUpdate(h.message(text, options), BOT_REQUEST_ID);
}

describe("linking from Telegram", () => {
  test.each(["/link", "/start"])("%s <code> links the chat and names the account", async (cmd) => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);

    await send(h, `${cmd} ${code}`);

    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).toMatchObject({
      chatId: CHATS.alice.chatId,
      telegramUserId: CHATS.alice.telegramUserId,
      username: CHATS.alice.username,
    });
    expect(h.replies.sent).toHaveLength(1);
    expect(h.replies.sent[0]?.chatId).toBe(CHATS.alice.chatId);
    expect(lastReply(h)).toContain(`Khizana account: ${DISPLAY_NAMES[ACCOUNTS.alice]}.`);
    expect(lastReply(h)).toContain(`unlink it at any time in Khizana ${SETTINGS}`);
    const linked = h.links.audit.events.find(
      (event) => event.action === TELEGRAM_LINK_AUDIT_ACTIONS.linked,
    );
    expect(linked).toMatchObject({ source: "telegram", requestId: BOT_REQUEST_ID });
    expect(handledLines(h).at(-1)).toMatchObject({
      outcome: UPDATE_OUTCOMES.linked,
      command: cmd.slice(1),
      chatType: "private",
      replied: true,
    });
  });

  test("a command addressed to the bot by name still counts", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    await send(h, `/link@khizana_test_bot ${code}`);
    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).not.toBeNull();
  });

  test("an unknown code gets a plain reply and links nothing", async () => {
    const h = createBotHarness();
    await send(h, `/link ${createRandomLinkCodes().generate()}`);
    await send(h, "/start not-a-code!");

    expect(h.replies.sent.map((reply) => reply.text)).toEqual([
      refusal("not_found"),
      refusal("not_found"),
    ]);
    expect(await h.links.store.links.findByChat(CHATS.alice.chatId)).toBeNull();
    expect(handledLines(h).at(-1)).toMatchObject({
      outcome: UPDATE_OUTCOMES.linkRefused,
      reason: "not_found",
    });
  });

  test("an expired code gets its own reply", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    h.links.advance(TELEGRAM_LINK_LIMITS.codeTtlMs);
    await send(h, `/link ${code}`);
    expect(lastReply(h)).toBe(refusal(TELEGRAM_LINK_ERROR_CODES.codeExpired));
  });

  test("a used code gets its own reply", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    await send(h, `/link ${code}`);
    await send(h, `/link ${code}`, { chat: CHATS.bob });
    expect(lastReply(h)).toBe(refusal(TELEGRAM_LINK_ERROR_CODES.codeUsed));
  });

  test("a chat linked to another account gets its own reply", async () => {
    const h = createBotHarness();
    await send(h, `/link ${await h.issueCode(ACCOUNTS.alice)}`);
    await send(h, `/link ${await h.issueCode(ACCOUNTS.bob)}`);
    expect(lastReply(h)).toBe(refusal(TELEGRAM_LINK_ERROR_CODES.chatInUse));
    expect(await h.links.store.links.findByUser(ACCOUNTS.bob)).toBeNull();
  });

  test("too many tries from one chat get a wait reply", async () => {
    const h = createBotHarness();
    for (let i = 0; i < TELEGRAM_LINK_LIMITS.attemptsPerChatPerWindow; i += 1) {
      await send(h, "/link nope");
    }
    await send(h, `/link ${await h.issueCode(ACCOUNTS.alice)}`);
    expect(lastReply(h)).toBe(refusal("rate_limited"));
  });

  test("a chat the link use case refuses as malformed gets a plain reply", async () => {
    const h = createBotHarness();
    const odd = { ...CHATS.alice, username: "not a username" };
    await send(h, `/link ${await h.issueCode(ACCOUNTS.alice)}`, { chat: odd });
    expect(lastReply(h)).toBe(refusal("unprocessable"));
  });

  test("no refusal reply carries an error code or internal detail", () => {
    for (const reply of LINK_REFUSAL_REPLIES.values()) {
      expect(reply).not.toMatch(/telegram_link\.|\/api/);
    }
  });

  test("/link without a code explains how to use it", async () => {
    const h = createBotHarness();
    await send(h, "/link");
    expect(lastReply(h)).toBe(BOT_REPLIES.linkUsage);
    expect(handledLines(h).at(-1)?.outcome).toBe(UPDATE_OUTCOMES.linkUsage);
  });
});

describe("help", () => {
  test("an unlinked chat is told how to link, with /link listed", async () => {
    const h = createBotHarness();
    await send(h, "/help");
    expect(lastReply(h)).toContain("not linked to Khizana yet");
    expect(lastReply(h)).toContain("/link <code>");
    expect(lastReply(h)).toContain("/help");
  });

  test("a linked chat sees its account and no /link", async () => {
    const h = createBotHarness();
    await send(h, `/link ${await h.issueCode(ACCOUNTS.alice)}`);
    await send(h, "/help");
    expect(lastReply(h)).toContain(`Khizana account: ${DISPLAY_NAMES[ACCOUNTS.alice]}.`);
    expect(lastReply(h)).not.toContain("/link");
    expect(lastReply(h)).toContain(`To unlink, open Khizana ${SETTINGS}.`);
  });

  test("/start without a code, an unknown command and plain text all get help", async () => {
    const h = createBotHarness();
    await send(h, "/start");
    await send(h, "/frobnicate now");
    await send(h, "hello there");
    await send(h, null);

    expect(h.replies.sent).toHaveLength(4);
    for (const reply of h.replies.sent) expect(reply.text).toContain("not linked to Khizana yet");
    expect(handledLines(h).map((line) => line.command)).toEqual([
      "start",
      "unknown",
      "none",
      "none",
    ]);
  });
});

describe("guards", () => {
  test.each(NON_PRIVATE_CHAT_TYPES)("a %s chat is ignored: no link and no reply", async (type) => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    await send(h, `/link ${code}`, { chatType: type });

    expect(await h.links.store.links.findByUser(ACCOUNTS.alice)).toBeNull();
    expect(h.replies.sent).toEqual([]);
    expect(handledLines(h)).toEqual([
      expect.objectContaining({ outcome: UPDATE_OUTCOMES.ignored, command: "none" }),
    ]);
  });

  test("an update with no message, or a message with no sender, is ignored", async () => {
    const h = createBotHarness();
    await h.router.handleUpdate({ updateId: 1, message: null }, BOT_REQUEST_ID);
    await send(h, "/help", { anonymous: true });
    expect(h.replies.sent).toEqual([]);
    expect(handledLines(h).map((line) => line.outcome)).toEqual([
      UPDATE_OUTCOMES.ignored,
      UPDATE_OUTCOMES.ignored,
    ]);
  });

  test("a redelivered update_id is answered once and acts once", async () => {
    const h = createBotHarness();
    const code = await h.issueCode(ACCOUNTS.alice);
    const update = h.message(`/link ${code}`);

    await h.router.handleUpdate(update, BOT_REQUEST_ID);
    await h.router.handleUpdate(update, BOT_REQUEST_ID);

    expect(h.replies.sent).toHaveLength(1);
    const linkRows = h.links.audit.events.filter(
      (event) => event.action === TELEGRAM_LINK_AUDIT_ACTIONS.linked,
    );
    expect(linkRows).toHaveLength(1);
    expect(handledLines(h).map((line) => line.outcome)).toEqual([
      UPDATE_OUTCOMES.linked,
      UPDATE_OUTCOMES.duplicate,
    ]);
  });

  test("no log line carries the code or the message text", async () => {
    const h = createBotHarness();
    const good = await h.issueCode(ACCOUNTS.alice);
    const stale = await h.issueCode(ACCOUNTS.bob);
    h.links.advance(TELEGRAM_LINK_LIMITS.codeTtlMs);
    const fresh = await h.issueCode(ACCOUNTS.alice);
    const typed = "my-private-words";

    await send(h, `/link ${fresh}`);
    await send(h, `/start ${stale}`, { chat: CHATS.bob });
    await send(h, `/${typed} ${good}`);
    await send(h, `${typed} ${good}`);

    expect(h.logLines.length).toBeGreaterThan(0);
    for (const line of h.logLines) {
      for (const secret of [good, stale, fresh, typed]) expect(line).not.toContain(secret);
    }
    expect(handledLines(h)[0]).toMatchObject({
      updateId: expect.any(Number),
      chatType: "private",
      command: "link",
      outcome: UPDATE_OUTCOMES.linked,
    });
  });
});

describe("failures", () => {
  test("a reply Telegram refuses is logged, and the update still counts as handled", async () => {
    const h = createBotHarness();
    h.replies.failNext();
    await send(h, "/help");
    expect(handledLines(h).at(-1)).toMatchObject({ outcome: UPDATE_OUTCOMES.help, replied: false });
    expect(logLines(h).some((line) => line.msg === "telegram reply not sent")).toBe(true);
  });

  test("an unexpected failure is logged by kind only and answered with a generic reply", async () => {
    const lines: string[] = [];
    const replies = createRecordingReplies();
    const code = "Zx81-secretish-code_00";
    const router = createTelegramCommandRouter({
      telegramLinks: {
        linkTelegram: async () => {
          throw new Error(`connection lost while reading ${code}`);
        },
      },
      accounts: createMemoryChatAccounts(createMemoryTelegramLinks().links, DISPLAY_NAMES),
      replies,
      seen: createRateWindowSeenUpdates(memoryRateLimiter(SEEN_UPDATE_WINDOW)),
      commands: createFakeOperationCommands(),
      logger: createLogger({
        name: "router-failure-test",
        level: "debug",
        destination: { write: (line: string) => lines.push(line) },
      }),
    });
    const h = createBotHarness();

    await router.handleUpdate(h.message(`/link ${code}`), BOT_REQUEST_ID);

    expect(replies.sent.map((reply) => reply.text)).toEqual([BOT_REPLIES.failed]);
    const failed = lines
      .map((line) => JSON.parse(line))
      .find((l) => l.msg === "telegram update failed");
    expect(failed).toMatchObject({ kind: "Error", command: "link" });
    for (const line of lines) expect(line).not.toContain(code);
  });
});

describe("app commands", () => {
  async function linkedAlice(h: BotHarness): Promise<void> {
    const code = await h.issueCode(ACCOUNTS.alice);
    await h.router.handleUpdate(h.message(`/link ${code}`), BOT_REQUEST_ID);
  }

  test("a linked private chat runs a declared command for its member", async () => {
    const h = createBotHarness();
    h.commands.reply("gym_today", { kind: COMMAND_RUN_KINDS.reply, text: "Push day" });
    await linkedAlice(h);
    await h.router.handleUpdate(h.message("/gym_today now"), BOT_REQUEST_ID);
    expect(lastReply(h)).toBe("Push day");
    expect(h.commands.runs).toEqual([
      {
        userId: ACCOUNTS.alice,
        chatId: CHATS.alice.chatId,
        command: "gym_today",
        argsText: "now",
        requestId: BOT_REQUEST_ID,
      },
    ]);
    expect(handledLines(h).at(-1)).toMatchObject({
      command: "app",
      outcome: UPDATE_OUTCOMES.appCommand,
      reason: COMMAND_RUN_KINDS.reply,
    });
  });

  test("an unlinked chat gets help and nothing runs", async () => {
    const h = createBotHarness();
    h.commands.reply("gym_today", { kind: COMMAND_RUN_KINDS.reply, text: "Push day" });
    await h.router.handleUpdate(h.message("/gym_today"), BOT_REQUEST_ID);
    expect(lastReply(h)).toContain("not linked");
    expect(h.commands.runs).toEqual([]);
  });

  test("a group chat is ignored and nothing runs", async () => {
    const h = createBotHarness();
    h.commands.reply("gym_today", { kind: COMMAND_RUN_KINDS.reply, text: "Push day" });
    await linkedAlice(h);
    const sent = h.replies.sent.length;
    await h.router.handleUpdate(h.message("/gym_today", { chatType: "group" }), BOT_REQUEST_ID);
    expect(h.replies.sent.length).toBe(sent);
    expect(h.commands.runs).toEqual([]);
  });

  test("help lists app commands for a linked chat only", async () => {
    const h = createBotHarness();
    h.commands.list([{ usage: "/gym_today", description: "show today's workout" }]);
    await h.router.handleUpdate(h.message("/help"), BOT_REQUEST_ID);
    expect(lastReply(h)).not.toContain("/gym_today");
    await linkedAlice(h);
    await h.router.handleUpdate(h.message("/help"), BOT_REQUEST_ID);
    expect(lastReply(h)).toContain("/gym_today - show today's workout");
  });

  test("an undeclared command still gets help", async () => {
    const h = createBotHarness();
    await linkedAlice(h);
    await h.router.handleUpdate(h.message("/gym_today"), BOT_REQUEST_ID);
    expect(lastReply(h)).toContain("Commands:");
    expect(h.commands.runs).toEqual([]);
  });
});
