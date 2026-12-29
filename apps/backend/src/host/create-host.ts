import type { MembershipGuard } from "@anbase/auth";
import { createKeysetCursorCodec, type KeysetCursorCodec } from "@anbase/db";
import type { Logger } from "@anbase/logger";
import type { WritableObjectStore } from "@anbase/storage";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import { HOST_SDK_VERSION, type MiniAppInfrastructure } from "@khizana/host-sdk";
import {
  type AuditSource,
  HOST_LIMITS,
  type HostLimits,
  PLATFORM_APP,
  SEARCH_LANGUAGES,
  TELEGRAM_LINK_LIMITS,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { Elysia } from "elysia";
import { createDrizzleRecords } from "../modules/app-records/adapters/drizzle-records";
import { createResolverRecords } from "../modules/app-records/application/record-use-cases";
import { activityRoutes } from "../modules/audit/adapters/http/activity-routes";
import { createPostgresAuditLog } from "../modules/audit/adapters/postgres-audit";
import { createActivityUseCases } from "../modules/audit/core/activity-use-cases";
import type { AuditFeedPort, AuditPort, AuditSinkKind } from "../modules/audit/core/audit-port";
import { backupRoutes } from "../modules/backup/http/backup-routes";
import { createCallerTransferAccess } from "../modules/data-transfer/adapters/caller-transfer-access";
import { createDrizzleImportRuns } from "../modules/data-transfer/adapters/drizzle-import-runs";
import { withHostedTransferAccess } from "../modules/data-transfer/adapters/hosted-transfer-access";
import {
  createTransferUseCases,
  TRANSFER_KINDS,
} from "../modules/data-transfer/application/transfer-use-cases";
import { transferRoutes } from "../modules/data-transfer/http/transfer-routes";
import { createDohDnsResolver } from "../modules/email/adapters/doh-dns-resolver";
import { createPostalMimeMailParser } from "../modules/email/adapters/postal-mime-parser";
import type { DnsResolver } from "../modules/email/application/dns-resolver";
import type { MailParser } from "../modules/email/application/mail-parser";
import type { MailDomainProvisioner } from "../modules/email/application/mail-provisioner";
import { fileRoutes } from "../modules/files/adapters/http/file-routes";
import { createDrizzleTelegramLinks } from "../modules/identity-links/adapters/drizzle-telegram-links";
import { createRandomLinkCodes } from "../modules/identity-links/adapters/random-link-codes";
import type { TelegramLinkEnv } from "../modules/identity-links/adapters/telegram-link-env";
import { createTelegramLinkUseCases } from "../modules/identity-links/application/telegram-link-use-cases";
import { telegramLinkRoutes } from "../modules/identity-links/http/telegram-link-routes";
import { createCronerRecurrence } from "../modules/jobs/adapters/croner-recurrence";
import { jobRoutes } from "../modules/jobs/adapters/http/job-routes";
import type { Recurrence, RecurrenceKind } from "../modules/jobs/core/recurrence";
import { createPostgresRateLimiter } from "../modules/mcp/adapters/postgres-rate-limiter";
import { createDrizzleInstallationRepository } from "../modules/mini-apps/adapters/drizzle-installations";
import { createDrizzleMemberChoiceRepository } from "../modules/mini-apps/adapters/drizzle-member-choices";
import { installationRoutes } from "../modules/mini-apps/adapters/http/installation-routes";
import { operationRoutes } from "../modules/mini-apps/adapters/http/operation-routes";
import { createManifestResolverRegistry } from "../modules/mini-apps/adapters/manifest-resolver-registry";
import { createStaticCatalog } from "../modules/mini-apps/adapters/static-catalog";
import { createCallerApps } from "../modules/mini-apps/core/caller-apps";
import type { MiniAppCatalog, MiniAppCatalogKind } from "../modules/mini-apps/core/catalog-port";
import { createInstallationUseCases } from "../modules/mini-apps/core/installation-use-cases";
import { createOperationUseCases } from "../modules/mini-apps/core/operation-use-cases";
import {
  notificationRoutes,
  unsubscribeRoutes,
} from "../modules/notify/adapters/http/notification-routes";
import { pushRoutes } from "../modules/notify/adapters/http/push-routes";
import type { HttpFetch } from "../modules/notify/adapters/telegram-bot-api";
import type { PushTransport } from "../modules/notify/core/push-transport";
import type { EmailPort } from "../modules/outbound-mail/application/email-port";
import { createDrizzlePages } from "../modules/pages/adapters/drizzle-pages";
import { pageHostedTransfers } from "../modules/pages/adapters/page-hosted-transfers";
import { PAGE_KIND_ADAPTERS } from "../modules/pages/adapters/page-kinds";
import { pageResources } from "../modules/pages/adapters/page-resolver";
import { markdownFileImporter } from "../modules/pages/application/markdown-file-importer";
import { createPageFileImport } from "../modules/pages/application/page-file-import";
import { largestBody } from "../modules/pages/application/page-kinds/resolve-kind";
import { createPageTransfer } from "../modules/pages/application/page-transfer";
import { pageRoutes } from "../modules/pages/http/page-routes";
import { createDrizzleLinkRepository } from "../modules/references/adapters/drizzle-links";
import { linkRoutes } from "../modules/references/adapters/http/link-routes";
import { createGuardedResolver } from "../modules/references/core/guarded-resolve";
import { withHostedApps, withHostedResources } from "../modules/references/core/hosted-resources";
import { createLinkPurgers } from "../modules/references/core/link-purgers";
import type { LinkRepository, LinkStoreKind } from "../modules/references/core/link-repository";
import type {
  ResolverRegistry,
  ResolverRegistryKind,
} from "../modules/references/core/resolver-registry-port";
import { createReferenceUseCases } from "../modules/references/core/use-cases";
import { reminderRoutes } from "../modules/reminders/http/reminder-routes";
import { reviewRoutes } from "../modules/review-scheduling/http/review-routes";
import { searchRoutes } from "../modules/search/adapters/http/search-routes";
import { createPostgresFtsSearchIndex } from "../modules/search/adapters/postgres-fts";
import type { SearchIndex, SearchIndexKind } from "../modules/search/core/search-index-port";
import { createSearchPurger } from "../modules/search/core/search-purger";
import { createSearchUseCases } from "../modules/search/core/use-cases";
import type { ActorResolver } from "../modules/shared/call-context";
import type { CallerPluginOptions } from "../modules/shared/http/caller";
import { createDrizzleUnitOfWork } from "../modules/shared/unit-of-work";
import { withNoteCommand } from "../modules/telegram-bot/application/note-command";
import { createOperationCommands } from "../modules/telegram-bot/application/operation-commands";
import {
  createDrizzleMemberHomes,
  createDrizzleWidgets,
} from "../modules/widgets/adapters/drizzle-widgets";
import { createHostWidgetSources } from "../modules/widgets/adapters/host-widget-sources";
import { createWidgetDataUseCases } from "../modules/widgets/application/widget-data-use-cases";
import { createWidgetUseCases } from "../modules/widgets/application/widget-use-cases";
import { widgetRoutes } from "../modules/widgets/http/widget-routes";
import {
  createBetterAuthDirectory,
  type OrganizationApi,
} from "../modules/workspaces/adapters/better-auth-directory";
import { createOrganizationMembership } from "../modules/workspaces/adapters/better-auth-organization";
import { createDenyAllMembership } from "../modules/workspaces/adapters/deny-all";
import { workspaceRoutes } from "../modules/workspaces/adapters/http/workspace-routes";
import type {
  WorkspaceDirectoryKind,
  WorkspaceDirectoryPort,
} from "../modules/workspaces/core/directory-port";
import type { MembershipKind, MembershipPort } from "../modules/workspaces/core/membership-port";
import { createWorkspaceUseCases } from "../modules/workspaces/core/workspace-use-cases";
import { createBackup, type HostBackupOptions } from "./create-backup";
import {
  createHostPorts,
  DEFAULT_PORT_ADAPTERS,
  type DurableExecutorResolver,
  type HostPortAdapterSelection,
  outboundFetch,
} from "./create-host-ports";
import { createHostMcp, type HostMcpOptions } from "./create-mcp";
import { createTelegramBotRoutes, telegramBotConfigured } from "./create-telegram-bot";
import { FIRST_PARTY_MINI_APPS } from "./first-party-mini-apps";
import type { HostEnv } from "./host-env";
import { fileStoreAdapter, mailProvisionerAdapter, pushTransportAdapter } from "./port-adapters";

export const HOST_VERSION = HOST_SDK_VERSION;
const HTTP_SOURCE = "web" satisfies AuditSource;
// Apps whose resources the host owns: pages live under the platform's own id.
const HOSTED_APPS = [PLATFORM_APP];

export interface HostAdapterSelection extends HostPortAdapterSelection {
  readonly membership: MembershipKind;
  readonly directory: WorkspaceDirectoryKind;
  readonly audit: AuditSinkKind;
  readonly catalog: MiniAppCatalogKind;
  readonly search: SearchIndexKind;
  readonly links: LinkStoreKind;
  readonly resolvers: ResolverRegistryKind;
  readonly recurrence: RecurrenceKind;
}

export const DEFAULT_HOST_ADAPTERS = {
  ...DEFAULT_PORT_ADAPTERS,
  membership: "better_auth_organization",
  directory: "better_auth_organization",
  audit: "postgres",
  catalog: "static",
  search: "postgres_fts",
  links: "postgres",
  resolvers: "manifest",
  recurrence: "croner",
} as const satisfies HostAdapterSelection;

/** Test doubles for ports whose production adapter cannot run in a test. */
export interface HostPortOverrides {
  readonly membership: MembershipPort;
  /** Every audit write, inside a transaction or not. */
  readonly audit: AuditPort;
  readonly auditFeed: AuditFeedPort;
  readonly directory: WorkspaceDirectoryPort;
  readonly catalog: MiniAppCatalog;
  /** The Bot API transport for the webhook's replies. */
  readonly telegramFetch: HttpFetch;
  /** Where a mail domain check reads DNS. */
  readonly dns: DnsResolver;
  /** Where an owner's mail domain is set up. */
  readonly mailProvisioner: MailDomainProvisioner;
  /** Where push messages go once the VAPID keys are set. */
  readonly pushTransport: PushTransport;
}

export interface HostOptions {
  /** The request-scoped database: `database.db` from `@khizana/db`. */
  readonly db: HostDb;
  readonly logger: Logger;
  readonly env: HostEnv;
  readonly resolveActor: ActorResolver;
  /** Where file bytes live; the Worker's R2 binding or the Bun process's S3 client. */
  readonly objectStore: WritableObjectStore;
  readonly email: EmailPort;
  /** Absent: every inbound message is refused as unreadable. */
  readonly mailParser?: MailParser;
  /** Absent, or null for a call, runs durable jobs in this process. */
  readonly durableExecutor?: DurableExecutorResolver;
  /** Required by the `better_auth_organization` membership. */
  readonly membershipGuard?: MembershipGuard<WorkspaceRole>;
  /** Required by the `better_auth_organization` directory: better-auth's `auth.api`. */
  readonly organizationApi?: OrganizationApi;
  readonly adapters?: HostAdapterSelection;
  readonly limits?: Partial<HostLimits>;
  readonly overrides?: Partial<HostPortOverrides>;
  readonly clock?: () => Date;
  /** Absent: no MCP endpoint and no connection routes. */
  readonly mcp?: HostMcpOptions;
  /** Absent: no bot is configured, so link codes carry no deep link. */
  readonly telegramLink?: TelegramLinkEnv;
  /** Absent: nothing is backed up, and asking for a backup is refused. */
  readonly backup?: HostBackupOptions;
}

function missing(kind: string, option: keyof HostOptions): never {
  throw new Error(`The ${kind} adapter needs HostOptions.${option}.`);
}

function membershipAdapter(
  kind: MembershipKind,
  guard: MembershipGuard<WorkspaceRole> | undefined,
): MembershipPort {
  switch (kind) {
    case "deny_all":
      return createDenyAllMembership();
    case "better_auth_organization":
      return createOrganizationMembership(guard ?? missing(kind, "membershipGuard"));
  }
}

function directoryAdapter(
  kind: WorkspaceDirectoryKind,
  api: OrganizationApi | undefined,
  db: HostDb,
  cursors: KeysetCursorCodec,
): WorkspaceDirectoryPort {
  switch (kind) {
    case "better_auth_organization":
      return createBetterAuthDirectory({
        api: api ?? missing(kind, "organizationApi"),
        db,
        cursors,
      });
  }
}

interface AuditStore {
  readonly sinkIn: (exec: HostDbExecutor) => AuditPort;
  readonly feed: AuditFeedPort;
}

function auditStore(kind: AuditSinkKind, db: HostDb, env: HostEnv, limits: HostLimits): AuditStore {
  switch (kind) {
    case "postgres": {
      const cursors = createKeysetCursorCodec(env.auditCursorKey);
      const log = createPostgresAuditLog({ cursors, maxPageSize: limits.activityMaxPageSize });
      return { sinkIn: log.sink, feed: log.feed(db) };
    }
  }
}

function catalogAdapter(
  kind: MiniAppCatalogKind,
  env: HostEnv,
  infrastructure: MiniAppInfrastructure,
  recurrence: Recurrence,
): MiniAppCatalog {
  switch (kind) {
    case "static": {
      const factories = env.miniApps.map((app) => FIRST_PARTY_MINI_APPS[app]);
      return createStaticCatalog(factories, infrastructure, HOST_VERSION, {
        validCron: recurrence.valid,
      });
    }
  }
}

function recurrenceAdapter(kind: RecurrenceKind): Recurrence {
  switch (kind) {
    case "croner":
      return createCronerRecurrence();
  }
}

function resolverRegistryAdapter(
  kind: ResolverRegistryKind,
  catalog: MiniAppCatalog,
): ResolverRegistry {
  switch (kind) {
    case "manifest":
      return createManifestResolverRegistry(catalog);
  }
}

function searchIndexAdapter(
  kind: SearchIndexKind,
  exec: HostDbExecutor,
  limits: HostLimits,
): SearchIndex {
  switch (kind) {
    case "postgres_fts":
      return createPostgresFtsSearchIndex(
        exec,
        SEARCH_LANGUAGES,
        limits.searchMaxHits * limits.searchOverfetch,
      );
  }
}

function linkStoreAdapter(
  kind: LinkStoreKind,
  registry: ResolverRegistry,
  cursors: KeysetCursorCodec,
): (exec: HostDbExecutor) => LinkRepository {
  switch (kind) {
    case "postgres": {
      const symmetricKinds = registry.symmetricLinkKinds();
      return (exec) => createDrizzleLinkRepository(exec, { cursors, symmetricKinds });
    }
  }
}

/** The one place that knows every concrete adapter. */
export function createHost(options: HostOptions) {
  const { db, logger, env } = options;
  const adapters = options.adapters ?? DEFAULT_HOST_ADAPTERS;
  const overrides = options.overrides ?? {};
  const limits: HostLimits = { ...HOST_LIMITS, ...options.limits };
  const clock = options.clock ?? (() => new Date());
  const hostLogger = logger.child({ component: "host" });

  const membership =
    overrides.membership ?? membershipAdapter(adapters.membership, options.membershipGuard);
  const store = auditStore(adapters.audit, db, env, limits);
  const auditOverride = overrides.audit;
  const auditIn = auditOverride === undefined ? store.sinkIn : () => auditOverride;
  const audit = auditIn(db);
  const infrastructure = { logger: logger.child({ component: "mini-app" }), clock };
  const recurrence = recurrenceAdapter(adapters.recurrence);
  const catalog =
    overrides.catalog ?? catalogAdapter(adapters.catalog, env, infrastructure, recurrence);
  const registry = withHostedResources(resolverRegistryAdapter(adapters.resolvers, catalog), [
    pageResources(createDrizzlePages(db, PAGE_KIND_ADAPTERS)),
  ]);
  const cursors = createKeysetCursorCodec(env.pageCursorKey);
  const linkStore = linkStoreAdapter(adapters.links, registry, cursors);
  const guarded = createGuardedResolver({
    registry,
    limits,
    logger: hostLogger,
    records: createResolverRecords(createDrizzleRecords(db)),
  });

  const callerApps = createCallerApps({
    catalog,
    membership,
    reads: {
      installations: createDrizzleInstallationRepository(db),
      choices: createDrizzleMemberChoiceRepository(db),
    },
  });
  const { appAccess } = callerApps;
  const hostedAppAccess = withHostedApps(appAccess, HOSTED_APPS);

  const references = createReferenceUseCases({
    appAccess: hostedAppAccess,
    registry,
    guarded,
    links: linkStore(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({ links: linkStore(exec), audit: auditIn(exec) })),
    failureSink: audit,
    clock,
    limits,
    cursors,
  });
  const searchIndex = searchIndexAdapter(adapters.search, db, limits);
  const search = createSearchUseCases({
    appAccess: hostedAppAccess,
    index: searchIndex,
    registry,
    guarded,
    limits,
  });
  const installations = createInstallationUseCases({
    catalog,
    membership,
    callerApps,
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      installations: createDrizzleInstallationRepository(exec),
      choices: createDrizzleMemberChoiceRepository(exec),
      audit: auditIn(exec),
    })),
    failureSink: audit,
    clock,
  });
  const ports = createHostPorts({
    db,
    logger: hostLogger,
    env,
    limits,
    clock,
    adapters,
    catalog,
    callerApps,
    hostedAppAccess,
    membership,
    registry,
    guarded,
    cursors,
    audit,
    auditIn,
    recurrence,
    references,
    search,
    appDataPurgers: [createSearchPurger(searchIndex), ...createLinkPurgers(linkStore(db))],
    objectStore: options.objectStore,
    email: options.email,
    dns: overrides.dns ?? createDohDnsResolver(outboundFetch),
    mailProvisioner:
      overrides.mailProvisioner ?? mailProvisionerAdapter(env, outboundFetch, hostLogger),
    mailParser: options.mailParser ?? createPostalMimeMailParser(),
    pushTransport: (vapid) =>
      overrides.pushTransport ??
      pushTransportAdapter(adapters.pushTransport, {
        vapid,
        fetch: outboundFetch,
        clock,
        logger: hostLogger,
      }),
    durableExecutor: options.durableExecutor,
    backupJobs: () => backup.jobs,
  });
  const { files, notify, push, jobs, reminders, reviews, pages, spaces } = ports;
  const operations = createOperationUseCases({
    callerApps,
    binder: ports.binder,
    logger: hostLogger,
  });

  const widgetDeps = {
    membership,
    widgets: createDrizzleWidgets(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      widgets: createDrizzleWidgets(exec),
      audit: auditIn(exec),
    })),
    sources: createHostWidgetSources({
      callerApps,
      operations,
      pages: createDrizzlePages(db, PAGE_KIND_ADAPTERS),
      kinds: PAGE_KIND_ADAPTERS,
    }),
    failureSink: audit,
    now: clock,
    newId: () => crypto.randomUUID(),
    logger: hostLogger,
  };
  const widgets = createWidgetUseCases(widgetDeps);
  const widgetData = createWidgetDataUseCases(widgetDeps);

  const hostedTransfers = pageHostedTransfers(createPageTransfer({ pages, spaces }));
  const transfers = createTransferUseCases({
    catalog,
    access: withHostedTransferAccess(
      createCallerTransferAccess(callerApps),
      membership,
      HOSTED_APPS,
    ),
    operations,
    hosted: hostedTransfers,
    runs: createDrizzleImportRuns(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      runs: createDrizzleImportRuns(exec),
      audit: auditIn(exec),
    })),
    failureSink: audit,
    now: clock,
  });
  const backup = createBackup({
    db,
    logger: hostLogger,
    clock,
    limits,
    cursors,
    membership,
    callerApps,
    recurrence,
    audit,
    auditIn,
    runs: ports.runs,
    transfers,
    hostedExports: hostedTransfers
      .filter((transfer) => transfer.kind === TRANSFER_KINDS.exports)
      .map((transfer) => ({ app: transfer.app, transfer: transfer.id })),
    files: fileStoreAdapter(adapters.files)(db).files,
    objectStore: options.objectStore,
    options: options.backup,
  });
  const directory =
    overrides.directory ??
    directoryAdapter(adapters.directory, options.organizationApi, db, cursors);
  const workspaces = createWorkspaceUseCases({
    membership,
    directory,
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      audit: auditIn(exec),
      memberHomes: createDrizzleMemberHomes(exec),
    })),
    failureSink: audit,
    clock,
    limits,
  });
  const rateWindow = { windowMs: TELEGRAM_LINK_LIMITS.rateWindowMs, now: clock };
  const telegramLinks = createTelegramLinkUseCases({
    links: createDrizzleTelegramLinks(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({
      links: createDrizzleTelegramLinks(exec),
      audit: auditIn(exec),
    })),
    failureSink: audit,
    codes: createRandomLinkCodes(),
    issueLimiter: createPostgresRateLimiter(db, {
      limit: TELEGRAM_LINK_LIMITS.issuesPerWindow,
      ...rateWindow,
    }),
    attemptLimiter: createPostgresRateLimiter(db, {
      limit: TELEGRAM_LINK_LIMITS.attemptsPerChatPerWindow,
      ...rateWindow,
    }),
    clock,
    codeTtlMs: TELEGRAM_LINK_LIMITS.codeTtlMs,
    botUsername: options.telegramLink?.botUsername ?? null,
    botConfigured: telegramBotConfigured(env),
  });
  const activity = createActivityUseCases({
    membership,
    feed: overrides.auditFeed ?? store.feed,
    limits,
  });

  const pageImport = createPageFileImport({
    membership,
    files: files.app,
    pages,
    importers: { md: markdownFileImporter },
  });

  const caller: CallerPluginOptions = { resolveActor: options.resolveActor, source: HTTP_SOURCE };
  const routes = new Elysia()
    .use(workspaceRoutes({ workspaces, caller, limits }))
    .use(activityRoutes({ activity, caller, limits }))
    .use(installationRoutes({ installations, caller }))
    .use(operationRoutes({ catalog, operations, caller }))
    .use(linkRoutes({ references, caller, limits }))
    .use(searchRoutes({ search, caller, limits }))
    .use(fileRoutes({ files: files.member, caller, limits }))
    .use(notificationRoutes({ notify, caller, limits }))
    .use(unsubscribeRoutes({ notify, rateLimiter: ports.unsubscribeLimiter }))
    .use(pushRoutes({ push, caller }))
    .use(jobRoutes({ jobs, caller, limits }))
    .use(reminderRoutes({ reminders, caller }))
    .use(reviewRoutes({ reviews, caller }))
    .use(
      pageRoutes({
        pages,
        spaces,
        pageImport,
        caller,
        maxBodyBytes: largestBody(PAGE_KIND_ADAPTERS),
      }),
    )
    .use(widgetRoutes({ widgets, widgetData, caller }))
    .use(transferRoutes({ transfers, caller }))
    .use(backupRoutes({ backups: backup.useCases, caller, limits }))
    .use(telegramLinkRoutes({ telegramLinks, caller }));

  const telegramBot = createTelegramBotRoutes({
    db,
    logger,
    env,
    clock,
    telegramLinks,
    commands: withNoteCommand(createOperationCommands({ catalog, directory, operations }), {
      directory,
      pages,
      spaces,
    }),
    fetch: overrides.telegramFetch ?? outboundFetch,
  });
  if (telegramBot !== null) routes.use(telegramBot);

  if (options.mcp !== undefined) {
    const mcp = createHostMcp(options.mcp, {
      db,
      logger,
      clock,
      version: HOST_VERSION,
      membership,
      audit,
      auditIn,
      catalog,
      operations,
      tools: { search, references, installations, activity },
      hostTools: {
        files: files.member,
        notify,
        push,
        jobs,
        workspaces,
        installations,
        reminders,
        reviews,
        transfers,
        backups: backup.useCases,
        pages,
        spaces,
        pageImport,
        widgets,
      },
      limits,
      caller,
    });
    routes.use(mcp.routes);
  }

  return {
    routes,
    useCases: {
      installations,
      operations,
      references,
      search,
      appAccess,
      workspaces,
      activity,
      files,
      notify,
      push,
      jobs,
      reminders,
      reviews,
      pages,
      spaces,
      widgets,
      widgetData,
      transfers,
      backups: backup.useCases,
      telegramLinks,
    },
    durable: ports.durable,
    email: ports.email,
  };
}

export type Host = ReturnType<typeof createHost>;
export type HostUseCases = Host["useCases"];
