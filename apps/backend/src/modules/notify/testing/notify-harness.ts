import { createKeysetCursorCodec } from "@anbase/db";
import { NotFoundError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import { memoryRateLimiter } from "@anbase/rate-limit";
import { formatRef, HOST_LIMITS, type ResourceRef } from "@khizana/shared/host";
import { createMemoryAuditLog } from "../../audit/testing/memory-audit";
import { createMemoryRuns } from "../../jobs/testing/memory-runs";
import type { GuardedResolver } from "../../references/core/guarded-resolve";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createEmailSender } from "../adapters/email-sender";
import { PUSH_CHANNEL } from "../adapters/push-sender";
import { createSentLinkNotificationLinks } from "../adapters/sent-link-notification-links";
import { createSignedUnsubscribeTokens } from "../adapters/signed-unsubscribe-tokens";
import { createTelegramSender } from "../adapters/telegram-sender";
import type { Recipient } from "../core/channel-sender";
import { createNotificationDelivery } from "../core/delivery";
import type { NotifyingApps } from "../core/recipient-directory";
import { reaches } from "../core/routing";
import { createUnreachableSender } from "../core/unreachable-sender";
import { createNotifyUseCases, NOTIFY_RATE_WINDOW_MS } from "../core/use-cases";
import { createMemoryNotifyingApps, createMemoryRecipients } from "./memory-directory";
import { createMemoryNotificationStore } from "./memory-notifications";
import { createRecordingEmail } from "./recording-email";
import { createRecordingTelegram, TEST_BOT_TOKEN } from "./recording-telegram";
import { testCursorKey } from "./test-keys";

export const WEB_ORIGIN = "https://khizana.test";
export const WS = { a: "ws-a", b: "ws-b" } as const;
export const APPS = { shared: "fixture", ownersOnly: "vault" } as const;
export const USERS = {
  owner: "u-owner",
  editor: "u-editor",
  viewer: "u-viewer",
  unverified: "u-unverified",
  outsider: "u-outsider",
} as const;
/** The editor has linked Telegram; nobody else has. */
export const EDITOR_TELEGRAM_CHAT = "7001";

const GRANTED_PREFIX = "granted-";
const logger = createLogger({ name: "notify-test", level: "silent" });

function member(userId: string, role: Recipient["role"], email: boolean = true): Recipient {
  const addresses = email ? { email: `${userId}@example.test` } : {};
  return { userId, name: `Name ${userId}`, role, addresses };
}

function linked(recipient: Recipient, chatId: string): Recipient {
  return { ...recipient, addresses: { ...recipient.addresses, telegram: chatId } };
}

/** Access derived from the same members and apps the use cases read, per caller. */
function directoryAccess(
  recipients: ReturnType<typeof createMemoryRecipients>,
  apps: NotifyingApps,
  appIds: readonly string[],
): AppAccessPort {
  return {
    async forCaller(ctx) {
      const userId = ctx.actor.userId;
      if (userId === null) throw new NotFoundError();
      const [caller] = await recipients.members(ctx.workspaceId, { userIds: [userId] });
      if (caller === undefined) throw new NotFoundError();
      const accessible = new Set<string>();
      for (const appId of appIds) {
        const app = await apps.find(ctx.workspaceId, appId);
        if (app !== null && reaches(appId, app, caller.role)) accessible.add(appId);
      }
      return { role: caller.role, accessible, shown: accessible };
    },
  };
}

const grantedOnly: GuardedResolver = {
  async cards(_ctx, refs) {
    const granted = refs.filter((ref: ResourceRef) => ref.id.startsWith(GRANTED_PREFIX));
    return new Map(
      granted.map((ref) => [formatRef(ref), { title: `Live ${ref.id}`, href: "/x" as const }]),
    );
  },
  embed: async () => null,
  match: async () => null,
};

export interface NotifyHarnessOptions {
  readonly perAppPerHour?: number;
  readonly tokenTtlMs?: number;
}

export function createNotifyHarness(options: NotifyHarnessOptions = {}) {
  const cursors = createKeysetCursorCodec(testCursorKey());
  const store = createMemoryNotificationStore(cursors);
  const recipients = createMemoryRecipients({
    [WS.a]: [
      member(USERS.owner, "owner"),
      linked(member(USERS.editor, "editor"), EDITOR_TELEGRAM_CHAT),
      member(USERS.viewer, "viewer"),
      member(USERS.unverified, "editor", false),
    ],
    [WS.b]: [member(USERS.outsider, "owner")],
  });
  const apps = createMemoryNotifyingApps();
  apps.set(WS.a, APPS.shared, { name: "Fixture", audience: "all_members" });
  apps.set(WS.a, APPS.ownersOnly, { name: "Vault", audience: "owners_only" });
  apps.set(WS.b, APPS.shared, { name: "Fixture", audience: "all_members" });
  const audit = createMemoryAuditLog();
  const runs = createMemoryRuns();
  const tokens = createSignedUnsubscribeTokens({
    secret: testCursorKey(),
    ttlMs: options.tokenTtlMs,
  });
  const email = createRecordingEmail();
  const telegram = createRecordingTelegram();
  const links = createSentLinkNotificationLinks(WEB_ORIGIN);
  let now = new Date("2026-09-28T10:00:00.000Z");
  const clock = () => now;

  const notify = createNotifyUseCases({
    appAccess: directoryAccess(recipients, apps, Object.values(APPS)),
    apps,
    recipients,
    inbox: store.inbox,
    settings: store.settings,
    uow: createMemoryUnitOfWork((tx) => ({
      inbox: store.inbox,
      settings: store.settings,
      runs: runs.inTransaction(tx),
      audit: audit.inTransaction(tx),
    })),
    failureSink: audit.sink,
    dispatcher: runs.dispatcher,
    rateLimiter: memoryRateLimiter({
      limit: options.perAppPerHour ?? HOST_LIMITS.notifyPerAppPerHour,
      windowMs: NOTIFY_RATE_WINDOW_MS,
    }),
    tokens,
    guarded: grantedOnly,
    cursors,
    limits: HOST_LIMITS,
    clock,
    logger,
  });
  const delivery = createNotificationDelivery({
    inbox: store.inbox,
    settings: store.settings,
    recipients,
    apps,
    senders: {
      email: createEmailSender(email.port),
      telegram: createTelegramSender({ botToken: TEST_BOT_TOKEN, fetch: telegram.fetch, logger }),
      push: createUnreachableSender(PUSH_CHANNEL),
    },
    tokens,
    links,
  });

  return {
    notify,
    delivery,
    store,
    recipients,
    apps,
    audit,
    runs,
    tokens,
    email,
    telegram,
    advance(ms: number) {
      now = new Date(now.getTime() + ms);
    },
    ctx(workspaceId: string, userId: string): CallContext {
      return buildCallContext({ workspaceId, actor: userActor(userId) });
    },
  };
}

export type NotifyHarness = ReturnType<typeof createNotifyHarness>;
