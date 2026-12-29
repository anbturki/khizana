import {
  ConflictError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import type { RateLimiterPort } from "@anbase/rate-limit";
import type { Actor, AuditSummary } from "@khizana/host-sdk";
import {
  type ActorKind,
  type AuditSource,
  PLATFORM_APP,
  TELEGRAM_LINK_STATUSES,
} from "@khizana/shared/host";
import { z } from "zod";
import { AUTH_AUDIT_TARGETS, TELEGRAM_LINK_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { Caller } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { toValidationIssues } from "../../shared/validation-issues";
import type { LinkCodes } from "./link-codes";
import { chatInUse, codeExpired, codeUsed } from "./telegram-link-errors";
import type {
  TelegramChat,
  TelegramLink,
  TelegramLinkRepository,
  TelegramLinkScope,
} from "./telegram-link-store";

const SESSION_ACTOR = "user" satisfies ActorKind;
const TELEGRAM_ACTOR = "telegram" satisfies ActorKind;
const TELEGRAM_SOURCE = "telegram" satisfies AuditSource;
const USERNAME_PREFIX = "@";
const DEEP_LINK_ORIGIN = "https://t.me";
const DEEP_LINK_PARAM = "start";
const RATE_KEYS = {
  issue: "telegram_link.issue",
  attempt: "telegram_link.attempt",
} as const;
const RATE_KEY_SEPARATOR = ":";

// Ids carry up to 52 significant bits (core.telegram.org/bots/api#chat): kept as decimal strings.
const telegramId = z.string().regex(/^-?\d{1,20}$/);
const chatSchema = z.object({
  chatId: telegramId,
  telegramUserId: telegramId,
  username: z
    .string()
    .regex(/^[A-Za-z0-9_]{1,32}$/)
    .nullable(),
});

export interface IssuedLinkCode {
  readonly code: string;
  /** Null when no bot is configured: the member sends `/link <code>` instead. */
  readonly deepLink: string | null;
  readonly expiresAt: Date;
}

export type TelegramLinkView =
  | {
      readonly status: typeof TELEGRAM_LINK_STATUSES.linked;
      readonly username: string | null;
      readonly linkedAt: Date;
    }
  | {
      readonly status:
        | typeof TELEGRAM_LINK_STATUSES.notLinked
        | typeof TELEGRAM_LINK_STATUSES.unavailable;
    };

export interface TelegramLinkAttempt {
  readonly code: string;
  /** The private chat the code arrived from, as the bot's webhook reported it. */
  readonly chat: TelegramChat;
  readonly requestId: string;
}

export interface LinkedTelegram {
  readonly userId: string;
}

export interface TelegramLinkUseCaseDeps {
  /** Reads outside a transaction. */
  readonly links: TelegramLinkRepository;
  readonly uow: UnitOfWork<TelegramLinkScope>;
  readonly failureSink: AuditPort;
  readonly codes: LinkCodes;
  /** Counted per member. */
  readonly issueLimiter: RateLimiterPort;
  /** Counted per chat, so one chat cannot work through codes. */
  readonly attemptLimiter: RateLimiterPort;
  readonly clock: () => Date;
  readonly codeTtlMs: number;
  readonly botUsername: string | null;
  /** Whether a bot answers on this server; without one no code can ever be used. */
  readonly botConfigured: boolean;
}

function userTarget(userId: string): AuditTarget {
  return { kind: AUTH_AUDIT_TARGETS.user, id: userId };
}

/** Linking is for a signed-in person only: an agent or a job never links a chat. */
function sessionUserId(caller: Caller): string {
  const { kind, userId } = caller.actor;
  if (kind !== SESSION_ACTOR || userId === null) throw new UnauthenticatedError();
  return userId;
}

function telegramActor(chat: TelegramChat): Actor {
  const label = chat.username === null ? chat.chatId : `${USERNAME_PREFIX}${chat.username}`;
  return { kind: TELEGRAM_ACTOR, id: chat.chatId, userId: null, label };
}

function rateKey(scope: string, subject: string): string {
  return [scope, subject].join(RATE_KEY_SEPARATOR);
}

async function admit(limiter: RateLimiterPort, key: string): Promise<void> {
  const result = await limiter.admit(key);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterMs);
}

function linkSummary(previous: TelegramLink | null, chat: TelegramChat): AuditSummary {
  return {
    before: { chatId: previous?.chatId ?? null },
    after: { chatId: chat.chatId },
  };
}

export function createTelegramLinkUseCases(deps: TelegramLinkUseCaseDeps) {
  const { links, codes, clock } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  function deepLinkFor(code: string): string | null {
    if (deps.botUsername === null) return null;
    const url = new URL(`/${deps.botUsername}`, DEEP_LINK_ORIGIN);
    url.searchParams.set(DEEP_LINK_PARAM, code);
    return url.toString();
  }

  async function issueCode(caller: Caller): Promise<IssuedLinkCode> {
    const userId = sessionUserId(caller);
    if (!deps.botConfigured) throw new ConflictError("Telegram is not set up on this server.");
    await admit(deps.issueLimiter, rateKey(RATE_KEYS.issue, userId));
    const code = codes.generate();
    const codeHash = await codes.digest(code);
    return runAudited(
      auditDeps,
      { ...caller, workspaceId: null },
      {
        action: TELEGRAM_LINK_AUDIT_ACTIONS.codeIssued,
        app: PLATFORM_APP,
        target: userTarget(userId),
        run: async (scope) => {
          const createdAt = clock();
          const expiresAt = new Date(createdAt.getTime() + deps.codeTtlMs);
          await scope.links.replaceCode({ codeHash, userId, createdAt, expiresAt });
          const issued = { code, deepLink: deepLinkFor(code), expiresAt };
          return changed(issued, { summary: { expiresAt: expiresAt.toISOString() } });
        },
      },
    );
  }

  async function status(caller: Caller): Promise<TelegramLinkView> {
    const link = await links.findByUser(sessionUserId(caller));
    if (link === null && !deps.botConfigured) return { status: TELEGRAM_LINK_STATUSES.unavailable };
    if (link === null) return { status: TELEGRAM_LINK_STATUSES.notLinked };
    return {
      status: TELEGRAM_LINK_STATUSES.linked,
      username: link.username,
      linkedAt: link.linkedAt,
    };
  }

  async function unlink(caller: Caller): Promise<void> {
    const userId = sessionUserId(caller);
    await runAudited(
      auditDeps,
      { ...caller, workspaceId: null },
      {
        action: TELEGRAM_LINK_AUDIT_ACTIONS.unlinked,
        app: PLATFORM_APP,
        target: userTarget(userId),
        run: async (scope) => {
          const removed = await scope.links.remove(userId);
          if (removed === null) return unchanged(undefined);
          return changed(undefined, { summary: { before: { chatId: removed.chatId } } });
        },
      },
    );
  }

  /**
   * Binds the chat a code arrived from to the member who issued the code. Unknown and malformed
   * codes are not found and leave no audit row; expired, used and contested ones are audited.
   */
  async function linkTelegram(attempt: TelegramLinkAttempt): Promise<LinkedTelegram> {
    const parsed = chatSchema.safeParse(attempt.chat);
    if (!parsed.success) throw new UnprocessableError(toValidationIssues(parsed.error));
    const chat = parsed.data;
    await admit(deps.attemptLimiter, rateKey(RATE_KEYS.attempt, chat.chatId));
    if (!codes.isWellFormed(attempt.code)) throw new NotFoundError();
    const codeHash = await codes.digest(attempt.code);
    const code = await links.findCode(codeHash);
    if (code === null) throw new NotFoundError();

    const call: AuditedCall = {
      actor: telegramActor(chat),
      source: TELEGRAM_SOURCE,
      requestId: attempt.requestId,
      workspaceId: null,
    };
    return runAudited(auditDeps, call, {
      action: TELEGRAM_LINK_AUDIT_ACTIONS.linked,
      app: PLATFORM_APP,
      target: userTarget(code.userId),
      run: async (scope) => {
        const now = clock();
        if (code.expiresAt.getTime() <= now.getTime()) throw codeExpired();
        const consumed = await scope.links.consumeCode(codeHash, now);
        if (!consumed) throw codeUsed();
        const holder = await scope.links.findByChat(chat.chatId);
        if (holder !== null && holder.userId !== code.userId) throw chatInUse();
        const previous = await scope.links.findByUser(code.userId);
        await scope.links.save({ ...chat, userId: code.userId, linkedAt: now });
        return changed({ userId: code.userId }, { summary: linkSummary(previous, chat) });
      },
    });
  }

  return { issueCode, status, unlink, linkTelegram };
}

export type TelegramLinkUseCases = ReturnType<typeof createTelegramLinkUseCases>;
