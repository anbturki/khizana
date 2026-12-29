import { describe, expect, spyOn, test } from "bun:test";
import {
  AppError,
  ConflictError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import {
  TELEGRAM_LINK_ERROR_CODES,
  TELEGRAM_LINK_LIMITS,
  TELEGRAM_LINK_STATUSES,
} from "@khizana/shared/host";
import { TELEGRAM_LINK_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { AUDIT_RESULT } from "../../audit/core/run-audited";
import { createRandomLinkCodes } from "../adapters/random-link-codes";
import {
  BOT_USERNAME,
  CHATS,
  createTelegramLinkHarness,
  TELEGRAM_HARNESS_START,
  type TelegramLinkHarness,
} from "../testing/telegram-link-harness";

const ALICE = "user-alice";
const BOB = "user-bob";
const CODE_CHARS = 22;
const LAST_MILLISECOND = TELEGRAM_LINK_LIMITS.codeTtlMs - 1;

async function issued(h: TelegramLinkHarness, userId: string): Promise<string> {
  return (await h.useCases.issueCode(h.caller(userId))).code;
}

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected the call to be rejected");
}

const unrelatedCodes = createRandomLinkCodes();

function wellFormedCode(): string {
  return unrelatedCodes.generate();
}

describe("issuing a link code", () => {
  test("returns a deep-link code that expires in ten minutes and stores only its digest", async () => {
    const h = createTelegramLinkHarness();
    const result = await h.useCases.issueCode(h.caller(ALICE));

    expect(result.code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(result.deepLink).toBe(`https://t.me/${BOT_USERNAME}?start=${result.code}`);
    expect(result.expiresAt).toEqual(
      new Date(TELEGRAM_HARNESS_START.getTime() + TELEGRAM_LINK_LIMITS.codeTtlMs),
    );
    const [stored] = h.store.codesOf(ALICE);
    expect(stored?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(h.store.codesOf(ALICE))).not.toContain(result.code);
  });

  test("audits the issue with the member as target and never the code", async () => {
    const h = createTelegramLinkHarness();
    const { code } = await h.useCases.issueCode(h.caller(ALICE));

    const [event] = h.audit.events;
    expect(h.audit.events).toHaveLength(1);
    expect(event).toMatchObject({
      action: TELEGRAM_LINK_AUDIT_ACTIONS.codeIssued,
      workspaceId: null,
      result: AUDIT_RESULT.success,
      target: { kind: "user", id: ALICE },
    });
    expect(JSON.stringify(h.audit.events)).not.toContain(code);
  });

  test("carries no deep link when no bot is configured", async () => {
    const h = createTelegramLinkHarness({ botUsername: null });
    expect((await h.useCases.issueCode(h.caller(ALICE))).deepLink).toBeNull();
  });

  test("a new code retires the member's earlier one", async () => {
    const h = createTelegramLinkHarness();
    const first = await issued(h, ALICE);
    await issued(h, ALICE);

    expect(h.store.codesOf(ALICE)).toHaveLength(1);
    expect(await rejection(h.useCases.linkTelegram(h.attempt(first)))).toBeInstanceOf(
      NotFoundError,
    );
  });

  test("is rate limited per member, and the refused call leaves no row", async () => {
    const h = createTelegramLinkHarness();
    for (let i = 0; i < TELEGRAM_LINK_LIMITS.issuesPerWindow; i += 1) await issued(h, ALICE);

    const refused = await rejection(h.useCases.issueCode(h.caller(ALICE)));
    expect(refused).toBeInstanceOf(RateLimitedError);
    expect(h.audit.events).toHaveLength(TELEGRAM_LINK_LIMITS.issuesPerWindow);
    expect(await issued(h, BOB)).toHaveLength(CODE_CHARS);
  });

  test("needs a signed-in person: an agent acting for the member is refused", async () => {
    const h = createTelegramLinkHarness();
    const agent = { kind: "mcp_client", id: "conn-1", userId: ALICE, label: "Agent" } as const;
    const refused = await rejection(h.useCases.issueCode(h.caller(ALICE, agent)));
    expect(refused).toBeInstanceOf(UnauthenticatedError);
    expect(h.audit.events).toHaveLength(0);
  });
});

describe("linking a chat with a code", () => {
  test("binds the chat to the member who issued the code and audits it as the chat", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);

    expect(await h.useCases.linkTelegram(h.attempt(code))).toEqual({ userId: ALICE });
    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBe(CHATS.alice.chatId);
    expect(await h.useCases.status(h.caller(ALICE))).toEqual({
      status: TELEGRAM_LINK_STATUSES.linked,
      username: CHATS.alice.username,
      linkedAt: TELEGRAM_HARNESS_START,
    });
    expect(h.audit.events.at(-1)).toMatchObject({
      action: TELEGRAM_LINK_AUDIT_ACTIONS.linked,
      actor: { kind: "telegram", id: CHATS.alice.chatId, userId: null, label: "@alice_tg" },
      source: "telegram",
      workspaceId: null,
      result: AUDIT_RESULT.success,
      target: { kind: "user", id: ALICE },
      summary: { before: { chatId: null }, after: { chatId: CHATS.alice.chatId } },
    });
    expect(JSON.stringify(h.audit.events)).not.toContain(code);
  });

  test("a code works until its last millisecond", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);
    h.advance(LAST_MILLISECOND);
    expect(await h.useCases.linkTelegram(h.attempt(code))).toEqual({ userId: ALICE });
  });

  test("an expired code is refused, links nothing and is audited", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);
    h.advance(TELEGRAM_LINK_LIMITS.codeTtlMs);

    const refused = await rejection(h.useCases.linkTelegram(h.attempt(code)));
    expect(refused).toBeInstanceOf(ConflictError);
    expect(refused.code).toBe(TELEGRAM_LINK_ERROR_CODES.codeExpired);
    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBeUndefined();
    expect(h.audit.events.at(-1)).toMatchObject({
      action: TELEGRAM_LINK_AUDIT_ACTIONS.linked,
      result: AUDIT_RESULT.failure,
      reason: TELEGRAM_LINK_ERROR_CODES.codeExpired,
      target: { kind: "user", id: ALICE },
    });
  });

  test("a used code is refused for any chat, keeps the first link and is audited", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);
    await h.useCases.linkTelegram(h.attempt(code));

    const refused = await rejection(h.useCases.linkTelegram(h.attempt(code, CHATS.bob)));
    expect(refused.code).toBe(TELEGRAM_LINK_ERROR_CODES.codeUsed);
    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBe(CHATS.alice.chatId);
    expect(await h.store.links.findByChat(CHATS.bob.chatId)).toBeNull();
    expect(h.audit.events.at(-1)).toMatchObject({
      result: AUDIT_RESULT.failure,
      reason: TELEGRAM_LINK_ERROR_CODES.codeUsed,
      actor: { kind: "telegram", id: CHATS.bob.chatId, label: CHATS.bob.chatId },
    });
  });

  test("concurrent attempts with one code link exactly once", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);

    const outcomes = await Promise.allSettled([
      h.useCases.linkTelegram(h.attempt(code, CHATS.alice)),
      h.useCases.linkTelegram(h.attempt(code, CHATS.bob)),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
  });

  test.each([
    ["too short", "abc"],
    ["too long", "A".repeat(CODE_CHARS + 1)],
    ["outside the alphabet", `${"A".repeat(CODE_CHARS - 1)}=`],
    ["with a space", `${"A".repeat(CODE_CHARS - 1)} `],
    ["an injection probe", "' OR 1=1 --AAAAAAAAAAA"],
    ["empty", ""],
  ])("a malformed code (%s) is not found, never looked up and leaves no row", async (_, code) => {
    const h = createTelegramLinkHarness();
    await issued(h, ALICE);
    const before = h.audit.events.length;
    const lookups = spyOn(h.store.links, "findCode");

    expect(await rejection(h.useCases.linkTelegram(h.attempt(code)))).toBeInstanceOf(NotFoundError);
    expect(lookups).not.toHaveBeenCalled();
    expect(h.audit.events).toHaveLength(before);
  });

  test("an unknown well-formed code is not found and leaves no row", async () => {
    const h = createTelegramLinkHarness();
    const refused = await rejection(h.useCases.linkTelegram(h.attempt(wellFormedCode())));
    expect(refused).toBeInstanceOf(NotFoundError);
    expect(h.audit.events).toHaveLength(0);
  });

  test("a chat that keeps guessing is rate limited, even once it sends the right code", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);
    for (let i = 0; i < TELEGRAM_LINK_LIMITS.attemptsPerChatPerWindow; i += 1) {
      await rejection(h.useCases.linkTelegram(h.attempt(wellFormedCode(), CHATS.bob)));
    }

    const refused = await rejection(h.useCases.linkTelegram(h.attempt(code, CHATS.bob)));
    expect(refused).toBeInstanceOf(RateLimitedError);
    expect(await h.useCases.linkTelegram(h.attempt(code, CHATS.alice))).toEqual({ userId: ALICE });
  });

  test("a chat linked to another member is refused and audited", async () => {
    const h = createTelegramLinkHarness();
    await h.useCases.linkTelegram(h.attempt(await issued(h, ALICE)));
    const bobsCode = await issued(h, BOB);

    const refused = await rejection(h.useCases.linkTelegram(h.attempt(bobsCode, CHATS.alice)));
    expect(refused.code).toBe(TELEGRAM_LINK_ERROR_CODES.chatInUse);
    expect(await h.store.linkedChats.chatIdFor(BOB)).toBeUndefined();
    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBe(CHATS.alice.chatId);
    expect(h.audit.events.at(-1)).toMatchObject({
      result: AUDIT_RESULT.failure,
      reason: TELEGRAM_LINK_ERROR_CODES.chatInUse,
      target: { kind: "user", id: BOB },
    });
  });

  test("linking again moves the member to the new chat", async () => {
    const h = createTelegramLinkHarness();
    await h.useCases.linkTelegram(h.attempt(await issued(h, ALICE)));
    await h.useCases.linkTelegram(h.attempt(await issued(h, ALICE), CHATS.bob));

    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBe(CHATS.bob.chatId);
    expect(await h.store.links.findByChat(CHATS.alice.chatId)).toBeNull();
    expect(h.audit.events.at(-1)?.summary).toEqual({
      before: { chatId: CHATS.alice.chatId },
      after: { chatId: CHATS.bob.chatId },
    });
  });

  test("a chat that is not a Telegram id is refused before any code is read", async () => {
    const h = createTelegramLinkHarness();
    const code = await issued(h, ALICE);
    const chat = { ...CHATS.alice, chatId: "1001; drop table" };

    expect(await rejection(h.useCases.linkTelegram(h.attempt(code, chat)))).toBeInstanceOf(
      UnprocessableError,
    );
    expect(h.store.codesOf(ALICE)[0]?.consumedAt).toBeNull();
  });
});

describe("status and unlinking", () => {
  test("a member who never linked reads not linked", async () => {
    const h = createTelegramLinkHarness();
    expect(await h.useCases.status(h.caller(ALICE))).toEqual({
      status: TELEGRAM_LINK_STATUSES.notLinked,
    });
  });

  test("unlinking removes the chat once and audits it", async () => {
    const h = createTelegramLinkHarness();
    await h.useCases.linkTelegram(h.attempt(await issued(h, ALICE)));
    const before = h.audit.events.length;

    await h.useCases.unlink(h.caller(ALICE));
    await h.useCases.unlink(h.caller(ALICE));

    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBeUndefined();
    expect(h.audit.events).toHaveLength(before + 1);
    expect(h.audit.events.at(-1)).toMatchObject({
      action: TELEGRAM_LINK_AUDIT_ACTIONS.unlinked,
      result: AUDIT_RESULT.success,
      target: { kind: "user", id: ALICE },
      summary: { before: { chatId: CHATS.alice.chatId } },
    });
  });

  test("another member sees nothing of the link and cannot remove it", async () => {
    const h = createTelegramLinkHarness();
    await h.useCases.linkTelegram(h.attempt(await issued(h, ALICE)));
    const before = h.audit.events.length;

    expect((await h.useCases.status(h.caller(BOB))).status).toBe(TELEGRAM_LINK_STATUSES.notLinked);
    await h.useCases.unlink(h.caller(BOB));

    expect(await h.store.linkedChats.chatIdFor(ALICE)).toBe(CHATS.alice.chatId);
    expect(h.audit.events).toHaveLength(before);
  });

  test("status and unlink need a signed-in person", async () => {
    const h = createTelegramLinkHarness();
    const job = { kind: "job", id: "job-1", userId: ALICE, label: "Job" } as const;
    expect(await rejection(h.useCases.status(h.caller(ALICE, job)))).toBeInstanceOf(
      UnauthenticatedError,
    );
    expect(await rejection(h.useCases.unlink(h.caller(ALICE, job)))).toBeInstanceOf(
      UnauthenticatedError,
    );
  });
});
