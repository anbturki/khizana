import type { KeysetCursorCodec } from "@anbase/db";
import type { Logger } from "@anbase/logger";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import { MAIL_PROVISIONER_KINDS, type PushTransportKind } from "@khizana/shared/host";
import { createCloudflareMailProvisioner } from "../modules/email/adapters/cloudflare-mail-provisioner";
import { createUnavailableMailProvisioner } from "../modules/email/adapters/unavailable-mail-provisioner";
import type { MailDomainProvisioner } from "../modules/email/application/mail-provisioner";
import {
  createDrizzleFileRepository,
  createDrizzleFileUsageRepository,
} from "../modules/files/adapters/drizzle-files";
import type {
  FileRepository,
  FileStoreKind,
  FileUsageRepository,
} from "../modules/files/core/file-repository";
import { createDrizzleLinkedTelegramChats } from "../modules/identity-links/adapters/drizzle-telegram-links";
import {
  createDrizzleJobStore,
  type DrizzleJobStore,
} from "../modules/jobs/adapters/drizzle-job-store";
import {
  createDurableRunDispatcher,
  type DurableRunDispatcherDeps,
} from "../modules/jobs/adapters/durable-dispatcher";
import type { JobStoreKind } from "../modules/jobs/core/job-store";
import type { RunDispatcherKind } from "../modules/jobs/core/run-dispatcher";
import type { RunDispatcher } from "../modules/jobs/core/use-case-types";
import { createDrizzleInstallationRepository } from "../modules/mini-apps/adapters/drizzle-installations";
import type { MiniAppCatalog } from "../modules/mini-apps/core/catalog-port";
import { createBetterAuthRecipients } from "../modules/notify/adapters/better-auth-recipients";
import {
  createDrizzleNotificationInbox,
  createDrizzleNotificationSettings,
} from "../modules/notify/adapters/drizzle-notifications";
import { createInstallationNotifyingApps } from "../modules/notify/adapters/installation-apps";
import { createPushSender, PUSH_CHANNEL } from "../modules/notify/adapters/push-sender";
import { createSignedUnsubscribeTokens } from "../modules/notify/adapters/signed-unsubscribe-tokens";
import type { HttpFetch } from "../modules/notify/adapters/telegram-bot-api";
import { createTelegramSender, TELEGRAM_CHANNEL } from "../modules/notify/adapters/telegram-sender";
import { createWebcryptoPushTransport } from "../modules/notify/adapters/webcrypto-push-transport";
import type { ChannelSender } from "../modules/notify/core/channel-sender";
import {
  type LinkedTelegramChatKind,
  type LinkedTelegramChats,
  NO_LINKED_TELEGRAM_CHATS,
} from "../modules/notify/core/linked-telegram-chats";
import type {
  UnsubscribeTokenKind,
  UnsubscribeTokens,
} from "../modules/notify/core/notification-links";
import type {
  NotificationInbox,
  NotificationSettings,
  NotificationStoreKind,
} from "../modules/notify/core/notification-store";
import type { PushSubscriptionStore } from "../modules/notify/core/push-subscriptions";
import type { PushTransport, VapidConfig } from "../modules/notify/core/push-transport";
import type {
  NotifyingAppKind,
  NotifyingApps,
  RecipientDirectory,
  RecipientDirectoryKind,
} from "../modules/notify/core/recipient-directory";
import { createUnreachableSender } from "../modules/notify/core/unreachable-sender";
import type { HostEnv } from "./host-env";

export interface HostPortAdapterSelection {
  readonly files: FileStoreKind;
  readonly notifications: NotificationStoreKind;
  readonly recipients: RecipientDirectoryKind;
  readonly telegramChats: LinkedTelegramChatKind;
  readonly notifyingApps: NotifyingAppKind;
  readonly unsubscribeTokens: UnsubscribeTokenKind;
  readonly jobs: JobStoreKind;
  readonly runDispatcher: RunDispatcherKind;
  readonly pushTransport: PushTransportKind;
}

export const DEFAULT_PORT_ADAPTERS = {
  files: "postgres",
  notifications: "postgres",
  recipients: "better_auth",
  telegramChats: "postgres",
  notifyingApps: "installations",
  unsubscribeTokens: "signed",
  jobs: "postgres",
  runDispatcher: "durable",
  pushTransport: "webcrypto_web_push",
} as const satisfies HostPortAdapterSelection;

export interface FileStores {
  readonly files: FileRepository;
  readonly usage: FileUsageRepository;
}

export interface NotificationStores {
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
}

export function fileStoreAdapter(kind: FileStoreKind): (exec: HostDbExecutor) => FileStores {
  switch (kind) {
    case "postgres":
      return (exec) => ({
        files: createDrizzleFileRepository(exec),
        usage: createDrizzleFileUsageRepository(exec),
      });
  }
}

export function notificationStoreAdapter(
  kind: NotificationStoreKind,
  cursors: KeysetCursorCodec,
): (exec: HostDbExecutor) => NotificationStores {
  switch (kind) {
    case "postgres":
      return (exec) => ({
        inbox: createDrizzleNotificationInbox(exec, { cursors }),
        settings: createDrizzleNotificationSettings(exec),
      });
  }
}

export function linkedTelegramChatsAdapter(
  kind: LinkedTelegramChatKind,
  db: HostDb,
): LinkedTelegramChats {
  switch (kind) {
    case "none":
      return NO_LINKED_TELEGRAM_CHATS;
    case "postgres":
      return createDrizzleLinkedTelegramChats(db);
  }
}

export function recipientAdapter(
  kind: RecipientDirectoryKind,
  db: HostDb,
  telegramChats: LinkedTelegramChats,
): RecipientDirectory {
  switch (kind) {
    case "better_auth":
      return createBetterAuthRecipients(db, telegramChats);
  }
}

/** Without a bot token nobody is reachable on Telegram, so nothing is ever requested. */
export function telegramSenderAdapter(
  env: HostEnv,
  fetch: HttpFetch,
  logger: Logger,
): ChannelSender {
  const botToken = env.telegramBotToken;
  if (botToken === undefined) return createUnreachableSender(TELEGRAM_CHANNEL);
  return createTelegramSender({ botToken, fetch, logger });
}

export interface PushTransportParts {
  readonly vapid: VapidConfig;
  readonly fetch: HttpFetch;
  readonly clock: () => Date;
  readonly logger: Logger;
}

export function pushTransportAdapter(
  kind: PushTransportKind,
  parts: PushTransportParts,
): PushTransport {
  switch (kind) {
    case "webcrypto_web_push":
      return createWebcryptoPushTransport(parts);
  }
}

export interface PushSenderParts {
  readonly subscriptions: PushSubscriptionStore;
  readonly transport: (vapid: VapidConfig) => PushTransport;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Without VAPID keys nobody is reachable by push, so nothing is ever sent. */
export function pushSenderAdapter(env: HostEnv, parts: PushSenderParts): ChannelSender {
  const vapid = env.push;
  if (vapid === undefined) return createUnreachableSender(PUSH_CHANNEL);
  return createPushSender({ ...parts, transport: parts.transport(vapid) });
}

const [CLOUDFLARE_PROVISIONER] = MAIL_PROVISIONER_KINDS;

export function mailProvisionerAdapter(
  env: HostEnv,
  fetch: HttpFetch,
  logger: Logger,
): MailDomainProvisioner {
  const config = env.mailProvisioner;
  if (config === undefined) return createUnavailableMailProvisioner();
  switch (config.kind) {
    case CLOUDFLARE_PROVISIONER:
      return createCloudflareMailProvisioner({ ...config, fetch, logger });
  }
}

export function notifyingAppsAdapter(
  kind: NotifyingAppKind,
  catalog: MiniAppCatalog,
  db: HostDb,
): NotifyingApps {
  switch (kind) {
    case "installations":
      return createInstallationNotifyingApps({
        catalog,
        installations: createDrizzleInstallationRepository(db),
      });
  }
}

export function unsubscribeTokenAdapter(
  kind: UnsubscribeTokenKind,
  env: HostEnv,
): UnsubscribeTokens {
  switch (kind) {
    case "signed":
      return createSignedUnsubscribeTokens({ secret: env.notifyUnsubscribeKey });
  }
}

export function jobStoreAdapter(
  kind: JobStoreKind,
  cursors: KeysetCursorCodec,
): (exec: HostDbExecutor) => DrizzleJobStore {
  switch (kind) {
    case "postgres":
      return (exec) => createDrizzleJobStore(exec, { cursors });
  }
}

export function runDispatcherAdapter(
  kind: RunDispatcherKind,
  deps: DurableRunDispatcherDeps,
): RunDispatcher {
  switch (kind) {
    case "durable":
      return createDurableRunDispatcher(deps);
  }
}
