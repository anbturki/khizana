import type { ApiKeyVerifierPort } from "@anbase/auth";
import type { Logger } from "@anbase/logger";
import type { RateLimiterPort } from "@anbase/rate-limit";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import type { HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import type { AuditPort } from "../modules/audit/core/audit-port";
import { createApiKeyAuthenticator } from "../modules/mcp/adapters/api-key-authenticator";
import { createDrizzleMcpConnectionRepository } from "../modules/mcp/adapters/drizzle-connections";
import { connectionRoutes } from "../modules/mcp/adapters/http/connection-routes";
import { mcpRoutes } from "../modules/mcp/adapters/http/mcp-routes";
import { createLocalMcpServer } from "../modules/mcp/adapters/json-rpc/server";
import { createPostgresRateLimiter } from "../modules/mcp/adapters/postgres-rate-limiter";
import { createAppToolFactory } from "../modules/mcp/adapters/tools/app-tools";
import { type BackupToolDeps, createBackupTools } from "../modules/mcp/adapters/tools/backup-tools";
import { createConnectionTools } from "../modules/mcp/adapters/tools/connection-tools";
import { createFileTools, type FileToolDeps } from "../modules/mcp/adapters/tools/file-tools";
import {
  createInstallationTools,
  type InstallationToolDeps,
} from "../modules/mcp/adapters/tools/installation-tools";
import { createJobTools, type JobToolDeps } from "../modules/mcp/adapters/tools/job-tools";
import {
  createNotificationTools,
  type NotificationToolDeps,
} from "../modules/mcp/adapters/tools/notification-tools";
import { createPageTools, type PageToolDeps } from "../modules/mcp/adapters/tools/page-tools";
import {
  createPlatformTools,
  type PlatformToolDeps,
} from "../modules/mcp/adapters/tools/platform-tools";
import { createPushTools, type PushToolDeps } from "../modules/mcp/adapters/tools/push-tools";
import {
  createReminderTools,
  type ReminderToolDeps,
} from "../modules/mcp/adapters/tools/reminder-tools";
import { createReviewTools, type ReviewToolDeps } from "../modules/mcp/adapters/tools/review-tools";
import {
  createTransferTools,
  type TransferToolDeps,
} from "../modules/mcp/adapters/tools/transfer-tools";
import { createWidgetTools, type WidgetToolDeps } from "../modules/mcp/adapters/tools/widget-tools";
import {
  createWorkspaceTools,
  type WorkspaceToolDeps,
} from "../modules/mcp/adapters/tools/workspace-tools";
import { createActivityNotifier } from "../modules/mcp/core/activity-notifier";
import { createAgentIdentityResolver } from "../modules/mcp/core/agent-identity";
import {
  createMcpConnectionUseCases,
  type McpConnectionUseCases,
} from "../modules/mcp/core/connection-use-cases";
import { createMcpGateway } from "../modules/mcp/core/gateway";
import { MCP_LIMITS } from "../modules/mcp/core/limits";
import type {
  McpAuthenticator,
  McpAuthenticatorKind,
  McpConnectionRepository,
  McpConnectionStoreKind,
  McpKeyIssuer,
  McpRateLimiterKind,
} from "../modules/mcp/core/ports";
import type { McpServer, McpServerKind, McpServerOptions } from "../modules/mcp/core/server-port";
import type { McpTool } from "../modules/mcp/core/tool";
import type { MiniAppCatalog } from "../modules/mini-apps/core/catalog-port";
import type { OperationUseCases } from "../modules/mini-apps/core/operation-use-cases";
import type { NotifyUseCases } from "../modules/notify/core/use-case-types";
import type { CallerPluginOptions } from "../modules/shared/http/caller";
import { createDrizzleUnitOfWork } from "../modules/shared/unit-of-work";
import type { MembershipPort } from "../modules/workspaces/core/membership-port";

export const MCP_SERVER_NAME = "khizana";

const INSTRUCTIONS =
  "Khizana is the user's personal workspace of mini-apps. Every tool acts for one member in one " +
  "workspace, within this connection's scopes. Call platform_whoami first; find saved things " +
  "with platform_search. References look like khizana:<app>/<kind>/<id>.";

export interface McpAdapterSelection {
  readonly server: McpServerKind;
  readonly authenticator: McpAuthenticatorKind;
  readonly connections: McpConnectionStoreKind;
  readonly rateLimiter: McpRateLimiterKind;
}

export const DEFAULT_MCP_ADAPTERS = {
  server: "local",
  authenticator: "api_key",
  connections: "postgres",
  rateLimiter: "postgres",
} as const satisfies McpAdapterSelection;

/** What only the composition root can supply: better-auth's key store sits outside the host. */
export interface HostMcpOptions {
  readonly verifier: ApiKeyVerifierPort;
  readonly keys: McpKeyIssuer;
  readonly allowedOrigins: readonly string[];
  readonly adapters?: McpAdapterSelection;
  /** A test double; production counts in Postgres. */
  readonly rateLimiter?: RateLimiterPort;
}

export interface HostToolDeps {
  readonly files: FileToolDeps["files"];
  readonly notify: NotificationToolDeps["notify"] & Pick<NotifyUseCases, "sendNotification">;
  readonly push: PushToolDeps["push"];
  readonly jobs: JobToolDeps["jobs"];
  readonly workspaces: WorkspaceToolDeps["workspaces"];
  readonly installations: InstallationToolDeps["installations"];
  readonly reminders: ReminderToolDeps["reminders"];
  readonly reviews: ReviewToolDeps["reviews"];
  readonly transfers: TransferToolDeps["transfers"];
  readonly backups: BackupToolDeps["backups"];
  readonly pages: PageToolDeps["pages"];
  readonly spaces: PageToolDeps["spaces"];
  readonly pageImport: PageToolDeps["imports"];
  readonly widgets: WidgetToolDeps["widgets"];
}

export interface HostMcpParts {
  readonly db: HostDb;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly version: string;
  readonly membership: MembershipPort;
  /** Every write outside a transaction. */
  readonly audit: AuditPort;
  /** Joins the transaction on `exec`, so the row commits or rolls back with the change. */
  readonly auditIn: (exec: HostDbExecutor) => AuditPort;
  readonly catalog: MiniAppCatalog;
  readonly operations: OperationUseCases;
  readonly tools: Omit<PlatformToolDeps, "limits">;
  readonly hostTools: HostToolDeps;
  readonly limits: HostLimits;
  readonly caller: CallerPluginOptions;
}

function connectionStore(
  kind: McpConnectionStoreKind,
): (exec: HostDbExecutor) => McpConnectionRepository {
  switch (kind) {
    case "postgres":
      return createDrizzleMcpConnectionRepository;
  }
}

function rateLimiterAdapter(kind: McpRateLimiterKind, parts: HostMcpParts): RateLimiterPort {
  switch (kind) {
    case "postgres":
      return createPostgresRateLimiter(parts.db, {
        limit: MCP_LIMITS.requestsPerWindow,
        windowMs: MCP_LIMITS.rateWindowMs,
        now: parts.clock,
      });
  }
}

interface AuthenticatorParts {
  readonly connections: McpConnectionRepository;
  readonly logger: Logger;
}

function authenticatorAdapter(
  kind: McpAuthenticatorKind,
  options: HostMcpOptions,
  parts: AuthenticatorParts,
): McpAuthenticator {
  switch (kind) {
    case "api_key":
      return createApiKeyAuthenticator({
        verifier: options.verifier,
        connections: parts.connections,
        logger: parts.logger,
      });
  }
}

function serverAdapter(kind: McpServerKind, options: McpServerOptions): McpServer {
  switch (kind) {
    case "local":
      return createLocalMcpServer(options);
  }
}

function platformTools(
  parts: HostMcpParts,
  connections: McpConnectionUseCases,
): readonly McpTool[] {
  const { limits, hostTools } = parts;
  return [
    ...createPlatformTools({ ...parts.tools, limits }),
    ...createWorkspaceTools({ workspaces: hostTools.workspaces, limits }),
    ...createInstallationTools({ installations: hostTools.installations }),
    ...createFileTools({ files: hostTools.files, limits }),
    ...createNotificationTools({ notify: hostTools.notify, limits }),
    ...createPushTools({ push: hostTools.push }),
    ...createJobTools({ jobs: hostTools.jobs, limits }),
    ...createReminderTools({ reminders: hostTools.reminders }),
    ...createReviewTools({ reviews: hostTools.reviews }),
    ...createTransferTools({ transfers: hostTools.transfers }),
    ...createBackupTools({ backups: hostTools.backups, limits }),
    ...createPageTools({
      pages: hostTools.pages,
      spaces: hostTools.spaces,
      imports: hostTools.pageImport,
    }),
    ...createWidgetTools({ widgets: hostTools.widgets }),
    ...createConnectionTools({ connections }),
  ];
}

/** The MCP endpoint and the connection routes behind Settings, Connected agents. */
export function createHostMcp(options: HostMcpOptions, parts: HostMcpParts) {
  const adapters = options.adapters ?? DEFAULT_MCP_ADAPTERS;
  const logger = parts.logger.child({ component: "mcp" });
  const store = connectionStore(adapters.connections);
  const connectionsRead = store(parts.db);

  const connections = createMcpConnectionUseCases({
    membership: parts.membership,
    catalog: parts.catalog,
    keys: options.keys,
    connections: connectionsRead,
    uow: createDrizzleUnitOfWork(parts.db, (exec) => ({
      connections: store(exec),
      audit: parts.auditIn(exec),
    })),
    failureSink: parts.audit,
    clock: parts.clock,
    logger,
  });
  const gateway = createMcpGateway({
    operations: parts.operations,
    platformTools: platformTools(parts, connections),
    appTools: createAppToolFactory(parts.operations),
    audit: parts.audit,
    clock: parts.clock,
    logger,
    activity: createActivityNotifier({
      notify: parts.hostTools.notify,
      clock: parts.clock,
      logger,
    }),
  });
  const server = serverAdapter(adapters.server, {
    serverInfo: { name: MCP_SERVER_NAME, version: parts.version },
    instructions: INSTRUCTIONS,
    allowedOrigins: options.allowedOrigins,
    authenticator: authenticatorAdapter(adapters.authenticator, options, {
      connections: connectionsRead,
      logger,
    }),
    rateLimiter: options.rateLimiter ?? rateLimiterAdapter(adapters.rateLimiter, parts),
    agentIdentity: createAgentIdentityResolver(),
    handler: gateway,
    logger,
  });

  const routes = new Elysia()
    .use(mcpRoutes(server))
    .use(connectionRoutes({ connections, caller: parts.caller }));
  return { routes, connections, gateway };
}
