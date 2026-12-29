import type { KeysetCursorCodec } from "@anbase/db";
import {
  type AnyDurableJob,
  type DurableExecutor,
  type ExecutionKind,
  inProcessExecutor,
} from "@anbase/durable";
import type { Logger } from "@anbase/logger";
import { memoryRateLimiter } from "@anbase/rate-limit";
import type { WritableObjectStore } from "@anbase/storage";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import {
  AI_JUDGE_LIMITS,
  type HostLimits,
  PAGE_FILE_ACCEPT,
  PAGE_LIMITS,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { createAnthropicJudge } from "../modules/ai-judge/adapters/anthropic-judge";
import { createDrizzleSpend } from "../modules/ai-judge/adapters/drizzle-spend";
import { createManifestRubricCatalog } from "../modules/ai-judge/adapters/manifest-rubric-catalog";
import { createUnavailableJudge } from "../modules/ai-judge/adapters/unavailable-judge";
import { createJudgeUseCases } from "../modules/ai-judge/application/judge-use-cases";
import { createDrizzleRecords } from "../modules/app-records/adapters/drizzle-records";
import { createRecordPurger } from "../modules/app-records/application/record-purger";
import { createRecordUseCases } from "../modules/app-records/application/record-use-cases";
import type { AuditPort } from "../modules/audit/core/audit-port";
import { createDrizzleMailDomainProvisions } from "../modules/email/adapters/drizzle-mail-domain-provisions";
import { createDrizzleMailDomains } from "../modules/email/adapters/drizzle-mail-domains";
import { createDrizzleWorkspaceOwners } from "../modules/email/adapters/drizzle-workspace-owners";
import { createEmailPortGateway } from "../modules/email/adapters/email-port-gateway";
import type { DnsResolver } from "../modules/email/application/dns-resolver";
import { createMailDomainUseCases } from "../modules/email/application/domain-use-cases";
import {
  type RawInboundMessage,
  receiveInboundMail,
} from "../modules/email/application/inbound-mail";
import { createMailDomainPurger } from "../modules/email/application/mail-domain-purger";
import type { MailParser } from "../modules/email/application/mail-parser";
import type { MailDomainProvisioner } from "../modules/email/application/mail-provisioner";
import { createMailRoutes } from "../modules/email/application/mail-routes";
import { createProvisionedDomains } from "../modules/email/application/provisioned-domains";
import { createSendMail } from "../modules/email/application/send-mail";
import { createInstallationFilePolicy } from "../modules/files/adapters/installation-file-policy";
import { createFilePurger } from "../modules/files/core/file-purger";
import { withHostedFileTypes } from "../modules/files/core/hosted-file-policy";
import { createFileUseCases, type FileModule } from "../modules/files/core/use-cases";
import { createDrizzleInstalledApps } from "../modules/jobs/adapters/drizzle-installed-apps";
import type { DrizzleJobStore } from "../modules/jobs/adapters/drizzle-job-store";
import { RUN_DISPATCH_PACE } from "../modules/jobs/adapters/durable-dispatcher";
import { createHostDurableJobs, runAttemptsFor } from "../modules/jobs/adapters/durable-jobs";
import { createJobRuntime, type JobRuntimeDeps } from "../modules/jobs/core/job-runtime";
import type { JobTxScope } from "../modules/jobs/core/job-store";
import { createJobUseCases, EVENT_RATE_WINDOW_MS } from "../modules/jobs/core/job-use-cases";
import type { Recurrence } from "../modules/jobs/core/recurrence";
import type {
  JobRuntime,
  PlatformJobHandler,
  RunDispatcher,
  RunQueue,
} from "../modules/jobs/core/use-case-types";
import { createPostgresRateLimiter } from "../modules/mcp/adapters/postgres-rate-limiter";
import { createDrizzleInstallationRepository } from "../modules/mini-apps/adapters/drizzle-installations";
import { createDrizzleMemberChoiceRepository } from "../modules/mini-apps/adapters/drizzle-member-choices";
import { createHostPortBinder } from "../modules/mini-apps/adapters/host-port-binder";
import { createAppPurge } from "../modules/mini-apps/core/app-purge";
import type { CallerAppsReader } from "../modules/mini-apps/core/caller-apps";
import type { MiniAppCatalog } from "../modules/mini-apps/core/catalog-port";
import { createHandlerUseCases } from "../modules/mini-apps/core/handler-use-cases";
import { createDrizzlePushSubscriptions } from "../modules/notify/adapters/drizzle-push-subscriptions";
import { createEmailSender } from "../modules/notify/adapters/email-sender";
import { UNSUBSCRIBE_RATE_LIMIT } from "../modules/notify/adapters/http/notification-routes";
import { createSentLinkNotificationLinks } from "../modules/notify/adapters/sent-link-notification-links";
import type { HttpFetch } from "../modules/notify/adapters/telegram-bot-api";
import { createNotificationDelivery } from "../modules/notify/core/delivery";
import type { PushTransport, VapidConfig } from "../modules/notify/core/push-transport";
import { createPushUseCases } from "../modules/notify/core/push-use-cases";
import { createNotifyUseCases, NOTIFY_RATE_WINDOW_MS } from "../modules/notify/core/use-cases";
import type { EmailPort } from "../modules/outbound-mail/application/email-port";
import { createDrizzlePages } from "../modules/pages/adapters/drizzle-pages";
import { createHostDerivedData } from "../modules/pages/adapters/host-derived-data";
import { createHostSectionSearch } from "../modules/pages/adapters/host-section-search";
import { createMdastPageMarkdown } from "../modules/pages/adapters/mdast-page-markdown";
import { PAGE_KIND_ADAPTERS } from "../modules/pages/adapters/page-kinds";
import { withLoggedFailures } from "../modules/pages/application/logged-derived";
import { createPageUseCases } from "../modules/pages/application/page-use-cases";
import { createSpaceUseCases } from "../modules/pages/application/space-use-cases";
import type { GuardedResolver } from "../modules/references/core/guarded-resolve";
import type { ResolverRegistry } from "../modules/references/core/resolver-registry-port";
import type { ReferenceUseCases } from "../modules/references/core/use-cases";
import { createCronerReminderClock } from "../modules/reminders/adapters/croner-reminder-clock";
import { createDrizzleReminders } from "../modules/reminders/adapters/drizzle-reminders";
import { createManifestReminderCatalog } from "../modules/reminders/adapters/manifest-reminder-catalog";
import { fireDueReminders } from "../modules/reminders/application/fire-due-reminders";
import { createNotifyReminderNotifier } from "../modules/reminders/application/notify-reminder-notifier";
import { createReminderUseCases } from "../modules/reminders/application/reminder-use-cases";
import { createDrizzleReviews } from "../modules/review-scheduling/adapters/drizzle-reviews";
import { createFsrsAlgorithm } from "../modules/review-scheduling/adapters/fsrs-algorithm";
import { createReviewUseCases } from "../modules/review-scheduling/application/review-use-cases";
import type { SearchUseCases } from "../modules/search/core/use-cases";
import type { AppAccessPort } from "../modules/shared/app-access-port";
import type { AppDataPurger } from "../modules/shared/app-data-purger";
import { createDrizzleUnitOfWork, type UnitOfWork } from "../modules/shared/unit-of-work";
import type { MembershipPort } from "../modules/workspaces/core/membership-port";
import type { HostEnv } from "./host-env";
import {
  fileStoreAdapter,
  type HostPortAdapterSelection,
  jobStoreAdapter,
  linkedTelegramChatsAdapter,
  notificationStoreAdapter,
  notifyingAppsAdapter,
  pushSenderAdapter,
  recipientAdapter,
  runDispatcherAdapter,
  telegramSenderAdapter,
  unsubscribeTokenAdapter,
} from "./port-adapters";

export { DEFAULT_PORT_ADAPTERS, type HostPortAdapterSelection } from "./port-adapters";

/** Backup work built after the ports, since it runs the export use cases; read on each call. */
export interface LateBackupJobs {
  readonly run: PlatformJobHandler;
  scheduleDue(now: Date): Promise<void>;
}

/** The executor for the current call, or null to run the job in this process. */
export type DurableExecutorResolver = () => DurableExecutor | null;

export interface HostPortParts {
  readonly db: HostDb;
  readonly logger: Logger;
  readonly env: HostEnv;
  readonly limits: HostLimits;
  readonly clock: () => Date;
  readonly adapters: HostPortAdapterSelection;
  readonly catalog: MiniAppCatalog;
  readonly callerApps: CallerAppsReader;
  /** The caller's apps plus the host's own resources, for the services that reach both. */
  readonly hostedAppAccess: AppAccessPort;
  readonly membership: MembershipPort;
  readonly registry: ResolverRegistry;
  readonly guarded: GuardedResolver;
  readonly cursors: KeysetCursorCodec;
  /** Every write outside a transaction. */
  readonly audit: AuditPort;
  readonly auditIn: (exec: HostDbExecutor) => AuditPort;
  readonly recurrence: Recurrence;
  readonly references: ReferenceUseCases;
  readonly search: SearchUseCases;
  /** The host-wide kinds of app data the composition root owns, for an owner's purge. */
  readonly appDataPurgers: readonly AppDataPurger[];
  readonly objectStore: WritableObjectStore;
  readonly email: EmailPort;
  readonly dns: DnsResolver;
  readonly mailProvisioner: MailDomainProvisioner;
  readonly mailParser: MailParser;
  /** Used only once the VAPID keys are set. */
  readonly pushTransport: (vapid: VapidConfig) => PushTransport;
  readonly durableExecutor?: DurableExecutorResolver;
  readonly backupJobs: () => LateBackupJobs;
}

interface RunPlumbing {
  readonly jobStore: (exec: HostDbExecutor) => DrizzleJobStore;
  readonly jobReads: DrizzleJobStore;
  readonly jobUow: UnitOfWork<JobTxScope>;
  readonly dispatcher: RunDispatcher;
  readonly inProcess: DurableExecutor;
}

const FILES_SWEEP = "files_sweep";
const REMINDERS_SWEEP = "reminders_sweep";
const APP_PURGE_SWEEP = "app_purge_sweep";
const BACKUP_SWEEP = "backup_schedule";
// Called through the global, as a runtime method detached from its object can lose `this`
// (developers.cloudflare.com/workers/observability/errors/#illegal-invocation-errors).
export const outboundFetch: HttpFetch = (url, init) => fetch(url, init);

function runPlumbing(parts: HostPortParts): RunPlumbing {
  const { db, adapters, auditIn } = parts;
  const jobStore = jobStoreAdapter(adapters.jobs, parts.cursors);
  const jobReads = jobStore(db);
  const inProcess = inProcessExecutor();
  const resolveExecutor = parts.durableExecutor ?? (() => null);
  const dispatcher = runDispatcherAdapter(adapters.runDispatcher, {
    executor: {
      dispatch: (event, data, options) =>
        (resolveExecutor() ?? inProcess).dispatch(event, data, options),
    },
    runs: jobReads.runs,
    clock: parts.clock,
    logger: parts.logger,
    pace: memoryRateLimiter(RUN_DISPATCH_PACE),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
  const jobUow = createDrizzleUnitOfWork(db, (exec) => ({
    ...jobStore(exec),
    audit: auditIn(exec),
  }));
  return { jobStore, jobReads, jobUow, dispatcher, inProcess };
}

function fileModule(parts: HostPortParts, plumbing: RunPlumbing): FileModule {
  const { db, auditIn, catalog } = parts;
  const stores = fileStoreAdapter(parts.adapters.files);
  return createFileUseCases({
    appAccess: parts.hostedAppAccess,
    policy: withHostedFileTypes(
      createInstallationFilePolicy({
        catalog,
        installations: createDrizzleInstallationRepository(db),
      }),
      { [PLATFORM_APP]: PAGE_FILE_ACCEPT },
    ),
    registry: parts.registry,
    guarded: parts.guarded,
    ...stores(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      ...stores(exec),
      audit: auditIn(exec),
      runs: plumbing.jobStore(exec).queue,
    })),
    objectStore: parts.objectStore,
    dispatcher: plumbing.dispatcher,
    failureSink: parts.audit,
    clock: parts.clock,
    limits: parts.limits,
    logger: parts.logger,
    webOrigin: parts.env.webAppUrl,
  });
}

function notifyModule(parts: HostPortParts, plumbing: RunPlumbing) {
  const { db, adapters, env, clock, limits } = parts;
  const stores = notificationStoreAdapter(adapters.notifications, parts.cursors);
  const telegramChats = linkedTelegramChatsAdapter(adapters.telegramChats, db);
  const recipients = recipientAdapter(adapters.recipients, db, telegramChats);
  const apps = notifyingAppsAdapter(adapters.notifyingApps, parts.catalog, db);
  const tokens = unsubscribeTokenAdapter(adapters.unsubscribeTokens, env);
  const notify = createNotifyUseCases({
    appAccess: parts.callerApps.appAccess,
    apps,
    recipients,
    ...stores(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      ...stores(exec),
      runs: plumbing.jobStore(exec).queue,
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    dispatcher: plumbing.dispatcher,
    rateLimiter: createPostgresRateLimiter(db, {
      limit: limits.notifyPerAppPerHour,
      windowMs: NOTIFY_RATE_WINDOW_MS,
      now: clock,
    }),
    tokens,
    guarded: parts.guarded,
    cursors: parts.cursors,
    limits,
    clock,
    logger: parts.logger,
  });
  const delivery = createNotificationDelivery({
    ...stores(db),
    recipients,
    apps,
    senders: {
      email: createEmailSender(parts.email),
      telegram: telegramSenderAdapter(env, outboundFetch, parts.logger),
      push: pushSenderAdapter(env, {
        subscriptions: createDrizzlePushSubscriptions(db),
        transport: parts.pushTransport,
        clock,
        logger: parts.logger,
      }),
    },
    tokens,
    links: createSentLinkNotificationLinks(env.webAppUrl),
  });
  const push = createPushUseCases({
    membership: parts.membership,
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      pushSubscriptions: createDrizzlePushSubscriptions(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    clock,
    publicKey: env.push?.publicKey ?? null,
  });
  return { notify, delivery, push };
}

function reminderModule(parts: HostPortParts, notify: ReturnType<typeof createNotifyUseCases>) {
  const { db, clock, catalog: apps } = parts;
  const catalog = createManifestReminderCatalog(apps);
  const reminderClock = createCronerReminderClock();
  const reminders = createReminderUseCases({
    appAccess: parts.callerApps.appAccess,
    catalog,
    clock: reminderClock,
    reminders: createDrizzleReminders(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      reminders: createDrizzleReminders(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    now: clock,
  });
  const notifier = createNotifyReminderNotifier({
    send: notify.sendNotification,
    catalog,
    requestId: () => crypto.randomUUID(),
    now: clock,
  });
  const store = createDrizzleReminders(db);
  async function sweep(now: Date): Promise<void> {
    await fireDueReminders({ reminders: store, clock: reminderClock, notifier }, now);
  }
  return { reminders, sweep };
}

function reviewModule(parts: HostPortParts) {
  const { db, clock } = parts;
  return createReviewUseCases({
    appAccess: parts.callerApps.appAccess,
    algorithms: { fsrs: createFsrsAlgorithm() },
    reviews: createDrizzleReviews(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      reviews: createDrizzleReviews(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    now: clock,
  });
}

function recordModule(parts: HostPortParts) {
  const { db, clock } = parts;
  return createRecordUseCases({
    appAccess: parts.callerApps.appAccess,
    records: createDrizzleRecords(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      records: createDrizzleRecords(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    now: clock,
  });
}

function pageModule(parts: HostPortParts, files: FileModule) {
  const { db, clock } = parts;
  const markdown = createMdastPageMarkdown();
  const deps = {
    membership: parts.membership,
    pages: createDrizzlePages(db, PAGE_KIND_ADAPTERS),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      pages: createDrizzlePages(exec, PAGE_KIND_ADAPTERS),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    now: clock,
    newId: () => crypto.randomUUID(),
    derived: withLoggedFailures(
      createHostDerivedData({
        references: parts.references,
        search: parts.search,
        files: files.app,
        limits: { ...parts.limits, filesPerPage: PAGE_LIMITS.filesPerPage },
        markdown,
        kinds: PAGE_KIND_ADAPTERS,
      }),
      parts.logger,
    ),
    markdown,
    sectionSearch: createHostSectionSearch(parts.search),
    kinds: PAGE_KIND_ADAPTERS,
  };
  return { pages: createPageUseCases(deps), spaces: createSpaceUseCases(deps) };
}

function reservedMailDomains(env: HostEnv): readonly string[] {
  const signIn = env.signInMailDomain;
  return signIn === undefined ? env.mailReservedDomains : [signIn, ...env.mailReservedDomains];
}

function emailModule(parts: HostPortParts) {
  const { db, clock, env } = parts;
  const domains = createDrizzleMailDomains(db);
  const provisions = createDrizzleMailDomainProvisions(db);
  const provisioned = createProvisionedDomains(env.emailDomains, provisions);
  const mailDomains = createMailDomainUseCases({
    appAccess: parts.callerApps.appAccess,
    membership: parts.membership,
    provisioned,
    provisioner: parts.mailProvisioner,
    provisions,
    reservedDomains: reservedMailDomains(env),
    listedDomains: env.emailDomains,
    domains,
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      mailDomains: createDrizzleMailDomains(exec),
      mailDomainProvisions: createDrizzleMailDomainProvisions(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    dns: parts.dns,
    logger: parts.logger,
    clock,
  });
  const mail = createSendMail({
    appAccess: parts.callerApps.appAccess,
    membership: parts.membership,
    provisioned,
    domains,
    gateway: createEmailPortGateway(parts.email, parts.logger),
    limiter: (window) => createPostgresRateLimiter(db, { ...window, now: clock }),
    audit: parts.audit,
    limits: parts.limits,
    accountDailyBudget: env.emailAppDailyBudget,
    clock,
  });
  const routes = createMailRoutes({
    domains,
    installations: createDrizzleInstallationRepository(db),
    provisioned,
    membership: parts.membership,
    owners: createDrizzleWorkspaceOwners(db),
    logger: parts.logger,
  });
  return { mailDomains, mail, routes };
}

function appPurgeModule(parts: HostPortParts, files: FileModule) {
  const { db, auditIn } = parts;
  return createAppPurge({
    installations: createDrizzleInstallationRepository(db),
    purgers: [
      createRecordPurger(createDrizzleRecords(db)),
      createMailDomainPurger({
        domains: createDrizzleMailDomains(db),
        provisions: createDrizzleMailDomainProvisions(db),
        provisioner: parts.mailProvisioner,
      }),
      ...parts.appDataPurgers,
      createFilePurger(files.maintenance),
    ],
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      installations: createDrizzleInstallationRepository(exec),
      choices: createDrizzleMemberChoiceRepository(exec),
      audit: auditIn(exec),
    })),
    failureSink: parts.audit,
    clock: parts.clock,
    logger: parts.logger,
    limits: parts.limits,
  });
}

function aiJudgeModule(parts: HostPortParts) {
  const { db, env, clock } = parts;
  const judge =
    env.anthropicApiKey === undefined
      ? createUnavailableJudge()
      : createAnthropicJudge({ apiKey: env.anthropicApiKey, model: env.aiJudgeModel });
  return createJudgeUseCases({
    appAccess: parts.callerApps.appAccess,
    rubrics: createManifestRubricCatalog(parts.catalog),
    judge,
    spend: createDrizzleSpend(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({ audit: parts.auditIn(exec) })),
    failureSink: parts.audit,
    rateLimiter: createPostgresRateLimiter(db, {
      limit: AI_JUDGE_LIMITS.perMemberPerHour,
      windowMs: AI_JUDGE_LIMITS.rateWindowMs,
      now: clock,
    }),
    dailySpendCapMicroUsd: env.aiJudgeDailySpendCapMicroUsd,
    globalDailySpendCapMicroUsd: env.aiJudgeGlobalDailySpendCapMicroUsd,
    now: clock,
  });
}

type RuntimeWork = Pick<JobRuntimeDeps, "handlers" | "platform" | "sweeps">;

/** One runtime per executor kind: how many attempts a run gets depends on who retries it. */
function durableRuntimes(parts: HostPortParts, plumbing: RunPlumbing, work: RuntimeWork) {
  const { clock, logger } = parts;
  const runtimes = new Map<ExecutionKind, JobRuntime>();

  function runtimeFor(kind: ExecutionKind): JobRuntime {
    const existing = runtimes.get(kind);
    if (existing !== undefined) return existing;
    const runtime = createJobRuntime({
      ...work,
      catalog: parts.catalog,
      installed: createDrizzleInstalledApps(parts.db),
      reads: plumbing.jobReads,
      uow: plumbing.jobUow,
      failureSink: parts.audit,
      dispatcher: plumbing.dispatcher,
      recurrence: parts.recurrence,
      membership: parts.membership,
      clock,
      logger,
      limits: parts.limits,
      maxAttempts: runAttemptsFor(kind),
    });
    runtimes.set(kind, runtime);
    return runtime;
  }

  function jobsFor(kind: ExecutionKind): readonly AnyDurableJob[] {
    return createHostDurableJobs({ runtime: () => runtimeFor(kind), kind, clock, logger });
  }

  plumbing.inProcess.register(jobsFor(plumbing.inProcess.kind));
  return { runtimeFor, jobsFor };
}

/** Files, notifications, schedules and events, and the ports a mini-app reaches them through. */
export function createHostPorts(parts: HostPortParts) {
  const plumbing = runPlumbing(parts);
  const files = fileModule(parts, plumbing);
  const { notify, delivery, push } = notifyModule(parts, plumbing);
  const reminders = reminderModule(parts, notify);
  const reviews = reviewModule(parts);
  const aiJudge = aiJudgeModule(parts);
  const records = recordModule(parts);
  const pages = pageModule(parts, files);
  const appPurge = appPurgeModule(parts, files);
  const email = emailModule(parts);
  const jobs = createJobUseCases({
    callerApps: parts.callerApps,
    reads: plumbing.jobReads,
    uow: plumbing.jobUow,
    failureSink: parts.audit,
    dispatcher: plumbing.dispatcher,
    rateLimiter: createPostgresRateLimiter(parts.db, {
      limit: parts.limits.eventsPerAppPerHour,
      windowMs: EVENT_RATE_WINDOW_MS,
      now: parts.clock,
    }),
    cursors: parts.cursors,
    clock: parts.clock,
    logger: parts.logger,
    limits: parts.limits,
  });
  const binder = createHostPortBinder({
    references: parts.references,
    search: parts.search,
    files: files.app,
    notify,
    jobs,
    reminders: reminders.reminders,
    reviews,
    aiJudge,
    records,
    spaces: pages.spaces,
    mailDomains: email.mailDomains,
    mail: email.mail,
    audit: parts.audit,
    membership: parts.membership,
    clock: parts.clock,
  });

  async function sweepFiles(now: Date): Promise<void> {
    await files.maintenance.sweepExpired(now);
  }
  const handlers = createHandlerUseCases({ callerApps: parts.callerApps, binder });
  const inbound = {
    routes: email.routes,
    parser: parts.mailParser,
    deliverer: handlers,
    logger: parts.logger,
    newId: () => crypto.randomUUID(),
  };
  const durable = durableRuntimes(parts, plumbing, {
    handlers,
    platform: {
      "notify.deliver": delivery.deliver,
      "files.purge": files.maintenance.purgeFile,
      "backup.run": (run) => parts.backupJobs().run(run),
    },
    sweeps: [
      { name: FILES_SWEEP, run: sweepFiles },
      { name: REMINDERS_SWEEP, run: reminders.sweep },
      { name: APP_PURGE_SWEEP, run: appPurge.runDue },
      { name: BACKUP_SWEEP, run: (now) => parts.backupJobs().scheduleDue(now) },
    ],
  });
  const unsubscribeLimiter = createPostgresRateLimiter(parts.db, {
    ...UNSUBSCRIBE_RATE_LIMIT,
    now: parts.clock,
  });

  return {
    files,
    notify,
    push,
    reminders: reminders.reminders,
    reviews,
    pages: pages.pages,
    spaces: pages.spaces,
    jobs,
    binder,
    unsubscribeLimiter,
    durable,
    email: {
      domains: email.mailDomains,
      send: email.mail,
      receive: (message: RawInboundMessage) => receiveInboundMail(inbound, message),
    },
    runs: {
      queueIn: (exec: HostDbExecutor): RunQueue => plumbing.jobStore(exec).queue,
      dispatcher: plumbing.dispatcher,
    },
  };
}

export type HostPorts = ReturnType<typeof createHostPorts>;
