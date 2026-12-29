// Project-owned: anbase wrote this file once and never changes it.
import type { ExecutionKind } from "@anbase/durable";
import { createLogger } from "@anbase/logger";
import { database } from "@khizana/db";
import { config } from "@khizana/shared/config";
import { Elysia } from "elysia";
import { createHost } from "../host/create-host";
import { currentWorkflowExecutor } from "../host/durable-executor";
import { type HostEnv, loadHostEnv } from "../host/host-env";
import { startInProcessTick } from "../host/in-process-tick";
import { lazyObjectStore } from "../host/lazy-object-store";
import { createSessionActorResolver } from "../host/session-actor";
import { createApiKeyVerifierAdapter } from "../lib/api-key-verifier";
import { auth } from "../lib/auth";
import { backupStorage } from "../lib/backup-storage";
import { email } from "../lib/email";
import { loadFileLimits } from "../lib/file-limits";
import { createBetterAuthKeyIssuer } from "../lib/mcp-key-issuer";
import { organizationGuard } from "../lib/organization-guard";
import { fileStoreAdapter } from "../lib/storage-settings";
import { backupTargets } from "../modules/backup/adapters";
import { loadBackupEnv } from "../modules/backup/adapters/backup-env";
import { loadTelegramLinkEnv } from "../modules/identity-links/adapters/telegram-link-env";
import type { ActorResolver } from "../modules/shared/call-context";

const logger = createLogger({ name: "api", level: config.log.level });
const WORKFLOWS = "cloudflare_workflows" satisfies ExecutionKind;
const IN_PROCESS = "in_process" satisfies ExecutionKind;

// Loaded on the first file call, so a process that never touches a file never opens the store.
const objectStore = lazyObjectStore(
  fileStoreAdapter(),
  async () => (await import("../lib/storage")).storage,
);
const telegramLink = loadTelegramLinkEnv(process.env);
const backupEnv = loadBackupEnv(process.env);
const backup = {
  targets: backupTargets({ env: backupEnv, bucket: backupStorage }),
  cron: backupEnv.cron,
};

/** The host on this app's database, sessions and workspaces. */
export function createAppHost(
  env: HostEnv,
  resolveActor: ActorResolver = createSessionActorResolver(auth.api, config.cors.origins),
) {
  return createHost({
    db: database.db,
    logger,
    env,
    resolveActor,
    objectStore,
    email,
    durableExecutor: currentWorkflowExecutor,
    membershipGuard: organizationGuard,
    organizationApi: auth.api,
    telegramLink,
    backup,
    limits: loadFileLimits(process.env),
    mcp: {
      verifier: createApiKeyVerifierAdapter(logger),
      keys: createBetterAuthKeyIssuer(),
      allowedOrigins: config.cors.origins,
    },
  });
}

// Built at module scope, where a Worker may compile routes and already sees its vars and secrets
// in process.env; database.db resolves to the request's own client on every query.
const host = createAppHost(loadHostEnv(process.env));

export const appRoutes = new Elysia({ name: "appRoutes" }).use(host.routes);

/** What the Worker's Workflow class runs; its wrangler `schedules` are `workflowSchedules` of these. */
export const hostDurableJobs = host.durable.jobsFor(WORKFLOWS);

/** The inbound mail port the Worker's `email()` handler feeds. */
export const appEmail = host.email;

/** For the Bun entry only: a Worker's tick comes from its Workflow schedule. */
export function startHostTick(): () => void {
  const runtime = host.durable.runtimeFor(IN_PROCESS);
  return startInProcessTick({ runtime, clock: () => new Date(), logger });
}
