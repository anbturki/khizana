import { errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import { member, organization, user } from "@khizana/db/schemas";
import type { HostPermission, MiniAppFactory } from "@khizana/host-sdk";
import type { HostLimits, WorkspaceRole } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import {
  createMemoryAuditLog,
  type MemoryAuditLog,
} from "../../modules/audit/testing/memory-audit";
import type { DnsResolver } from "../../modules/email/application/dns-resolver";
import type { MailParser } from "../../modules/email/application/mail-parser";
import type { MailDomainProvisioner } from "../../modules/email/application/mail-provisioner";
import { createStaticCatalog } from "../../modules/mini-apps/adapters/static-catalog";
import type { HttpFetch } from "../../modules/notify/adapters/telegram-bot-api";
import type { PushTransport } from "../../modules/notify/core/push-transport";
import {
  createRecordingEmail,
  type RecordingEmail,
} from "../../modules/notify/testing/recording-email";
import type { CallContext } from "../../modules/shared/call-context";
import { buildCallContext, userActor } from "../../modules/shared/testing/call-context";
import { inRolledBackHostDb } from "../../modules/shared/testing/host-database";
import {
  createMemoryObjectStore,
  type MemoryObjectStore,
} from "../../modules/shared/testing/memory-object-store";
import { workspaces } from "../../modules/shared/testing/workspaces";
import {
  createMemoryMembership,
  type MemoryMembership,
} from "../../modules/workspaces/testing/memory-membership";
import { createMembershipListingDirectory } from "../../modules/workspaces/testing/unwired-directory";
import type { HostBackupOptions } from "../create-backup";
import { createHost, HOST_VERSION, type Host } from "../create-host";
import type { HostEnv } from "../host-env";

export const TEST_USER_HEADER = "x-test-user";
const SECRET_KEY_BYTES = 32;
const JSON_CONTENT_TYPE = "application/json";
const TEST_WEB_APP_URL = "http://localhost:3960";
const logger = createLogger({ name: "host-test", level: "silent" });

export type AppFactory = MiniAppFactory<HostPermission, HostPermission>;

export interface HarnessUsers {
  readonly owner: string;
  readonly editor: string;
  readonly viewer: string;
  /** Owner of workspace B and nothing in A. */
  readonly outsider: string;
}

export interface HttpResult {
  readonly status: number;
  readonly body: unknown;
  readonly requestId: string | null;
}

export interface CallOptions {
  /** A user id; omitted means an unauthenticated request. */
  readonly as?: string;
  readonly body?: unknown;
}

export interface HostHarness {
  readonly db: HostDb;
  readonly ws: { readonly a: string; readonly b: string };
  readonly users: HarnessUsers;
  readonly audit: MemoryAuditLog;
  readonly membership: MemoryMembership;
  readonly objects: MemoryObjectStore;
  readonly email: RecordingEmail;
  host(): Host;
  /** Rebuilds the host on the same database, for example with a newer app version. */
  /** `env` replaces settings for the rebuilt host only, such as the provisioned mail domains. */
  rebuild(apps: readonly AppFactory[], env?: Partial<HostEnv>): void;
  call(method: string, path: string, options?: CallOptions): Promise<HttpResult>;
  /** A raw request, for a body that is not JSON such as an upload. */
  fetch(path: string, init: RequestInit, as?: string): Promise<Response>;
  ctx(workspaceId: string, userId: string): CallContext;
}

export interface HarnessOptions {
  readonly apps: readonly AppFactory[];
  readonly limits?: Partial<HostLimits>;
  /** A function gets the test's workspace ids, for settings that name a workspace. */
  readonly env?: Partial<HostEnv> | ((ws: HostHarness["ws"]) => Partial<HostEnv>);
  readonly telegramFetch?: HttpFetch;
  readonly backup?: HostBackupOptions;
  readonly dns?: DnsResolver;
  readonly mailProvisioner?: MailDomainProvisioner;
  readonly mailParser?: MailParser;
  readonly pushTransport?: PushTransport;
}

function secretKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SECRET_KEY_BYTES));
  return Buffer.from(bytes).toString("base64");
}

/** Fresh keys each time and the local web origin; no app is on until a test names one. */
export function testHostEnv(): HostEnv {
  return {
    miniApps: [],
    pageCursorKey: secretKey(),
    auditCursorKey: secretKey(),
    webAppUrl: TEST_WEB_APP_URL,
    notifyUnsubscribeKey: secretKey(),
    telegramBotToken: undefined,
    telegramWebhookSecret: undefined,
    anthropicApiKey: undefined,
    aiJudgeModel: undefined,
    aiJudgeDailySpendCapMicroUsd: 1_000_000,
    aiJudgeGlobalDailySpendCapMicroUsd: 20_000_000,
    emailDomains: [],
    emailAppDailyBudget: 200,
    signInMailDomain: undefined,
    mailProvisioner: undefined,
    mailReservedDomains: [],
    push: undefined,
  };
}

async function insertUsers(db: HostDb): Promise<HarnessUsers> {
  const ids = {
    owner: crypto.randomUUID(),
    editor: crypto.randomUUID(),
    viewer: crypto.randomUUID(),
    outsider: crypto.randomUUID(),
  };
  const rows = Object.entries(ids).map(([name, id]) => ({
    id,
    name,
    email: `${id}@example.test`,
    emailVerified: true,
  }));
  await db.insert(user).values(rows);
  return ids;
}

function memberships(ws: HostHarness["ws"], users: HarnessUsers) {
  const inA: [string, WorkspaceRole][] = [
    [users.owner, "owner"],
    [users.editor, "editor"],
    [users.viewer, "viewer"],
  ];
  return [
    ...inA.map(([userId, role]) => ({ workspaceId: ws.a, userId, role })),
    { workspaceId: ws.b, userId: users.outsider, role: "owner" as const },
  ];
}

/** Workspaces are organizations: the rows host tables reference and notify reads members from. */
async function insertWorkspaces(
  db: HostDb,
  ws: HostHarness["ws"],
  members: ReturnType<typeof memberships>,
): Promise<void> {
  const createdAt = new Date();
  const orgs = [ws.a, ws.b].map((id) => ({ id, name: id, slug: `ws-${id}`, createdAt }));
  await db.insert(organization).values(orgs);
  const rows = members.map(({ workspaceId, userId, role }) => ({
    id: crypto.randomUUID(),
    organizationId: workspaceId,
    userId,
    role,
    createdAt,
  }));
  await db.insert(member).values(rows);
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  return text === "" ? null : JSON.parse(text);
}

/**
 * Every request shares one connection inside the rolled-back test transaction, where two open
 * savepoints at once break each other. Running one host transaction at a time keeps requests
 * concurrent, as they are against a pool, without that.
 */
function oneTransactionAtATime(db: HostDb): HostDb {
  let queue: Promise<unknown> = Promise.resolve();
  function transaction<T>(work: (tx: HostDbExecutor) => Promise<T>): Promise<T> {
    const run = queue.then(() => db.transaction(work));
    queue = run.catch(() => undefined);
    return run;
  }
  return {
    select: db.select.bind(db),
    selectDistinct: db.selectDistinct.bind(db),
    insert: db.insert.bind(db),
    update: db.update.bind(db),
    delete: db.delete.bind(db),
    execute: db.execute.bind(db),
    $count: db.$count.bind(db),
    transaction,
  };
}

export async function withHost(
  options: HarnessOptions,
  work: (harness: HostHarness) => Promise<void>,
): Promise<void> {
  await inRolledBackHostDb(async (db) => {
    const ws = workspaces();
    const users = await insertUsers(db);
    const members = memberships(ws, users);
    await insertWorkspaces(db, ws, members);
    const audit = createMemoryAuditLog();
    const membership = createMemoryMembership(members);
    const objects = createMemoryObjectStore();
    const email = createRecordingEmail();
    const envOverrides = typeof options.env === "function" ? options.env(ws) : options.env;
    const env = { ...testHostEnv(), ...envOverrides };

    const build = (apps: readonly AppFactory[], hostEnv: HostEnv = env) => {
      const clock = () => new Date();
      const catalog = createStaticCatalog(apps, { logger, clock }, HOST_VERSION);
      const host = createHost({
        db: oneTransactionAtATime(db),
        logger,
        env: hostEnv,
        resolveActor: async (request) => {
          const userId = request.headers.get(TEST_USER_HEADER);
          return userId === null ? null : userActor(userId);
        },
        objectStore: objects,
        email: email.port,
        limits: options.limits,
        backup: options.backup,
        mailParser: options.mailParser,
        overrides: {
          dns: options.dns,
          mailProvisioner: options.mailProvisioner,
          membership,
          audit: audit.sink,
          catalog,
          directory: createMembershipListingDirectory(members),
          telegramFetch: options.telegramFetch,
          pushTransport: options.pushTransport,
        },
      });
      const app = new Elysia().use(requestIdPlugin).use(errorPlugin(logger)).use(host.routes);
      return { host, app };
    };
    let current = build(options.apps);

    const harness: HostHarness = {
      db,
      ws,
      users,
      audit,
      membership,
      objects,
      email,
      host: () => current.host,
      rebuild(apps, override) {
        current = build(apps, { ...env, ...override });
      },
      async call(method, path, { as, body } = {}) {
        const headers = new Headers();
        if (as !== undefined) headers.set(TEST_USER_HEADER, as);
        if (body !== undefined) headers.set("content-type", JSON_CONTENT_TYPE);
        const payload = body === undefined ? undefined : JSON.stringify(body);
        const request = new Request(`http://localhost${path}`, { method, headers, body: payload });
        const response = await current.app.handle(request);
        return {
          status: response.status,
          body: await readBody(response),
          requestId: response.headers.get("x-request-id"),
        };
      },
      fetch(path, init, as) {
        const headers = new Headers(init.headers);
        if (as !== undefined) headers.set(TEST_USER_HEADER, as);
        return current.app.handle(new Request(`http://localhost${path}`, { ...init, headers }));
      },
      ctx: (workspaceId, userId) => buildCallContext({ workspaceId, actor: userActor(userId) }),
    };
    await work(harness);
  });
}

export function workspacePath(workspaceId: string, rest: string): string {
  return `/api/workspaces/${workspaceId}${rest}`;
}

/** The wire body, loose on purpose so a test can send what a client should not. */
export interface InstallBody {
  readonly audience?: string;
  readonly activationPolicy?: string;
  readonly settings?: unknown;
  readonly grant?: readonly string[];
}

export const DEFAULT_GRANT: readonly HostPermission[] = ["references.read"];

/** Installs an app as the workspace's owner; defaults to every member seeing it. */
export function install(
  harness: HostHarness,
  workspaceId: string,
  app: string,
  body: InstallBody = {},
): Promise<HttpResult> {
  const owner = workspaceId === harness.ws.a ? harness.users.owner : harness.users.outsider;
  return harness.call("PUT", workspacePath(workspaceId, `/installations/${app}`), {
    as: owner,
    body: {
      audience: "all_members",
      activationPolicy: "default_on",
      grant: DEFAULT_GRANT,
      ...body,
    },
  });
}

const errorIssues = z.object({ issues: z.array(z.object({ path: z.string() })) });

export function issuePaths(result: HttpResult): readonly string[] {
  return errorIssues.parse(result.body).issues.map((issue) => issue.path);
}

const errorBody = z.object({ code: z.string(), message: z.string() });

/** The error body without its per-request id, to compare two answers. */
export function errorShape(result: HttpResult) {
  return { status: result.status, ...errorBody.parse(result.body) };
}
