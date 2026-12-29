import { createKeysetCursorCodec } from "@anbase/db";
import { createLogger } from "@anbase/logger";
import { memoryRateLimiter } from "@anbase/rate-limit";
import {
  createGrantView,
  type EventSubscriber,
  type HostPermission,
  type Job,
  REF_CONTRACT_VERSION,
} from "@khizana/host-sdk";
import { HOST_LIMITS, type HostLimits, type MiniAppAudience } from "@khizana/shared/host";
import { z } from "zod";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import { createCallerApps } from "../../mini-apps/core/caller-apps";
import type { MiniAppCatalog, RegisteredMiniApp } from "../../mini-apps/core/catalog-port";
import { createHandlerUseCases } from "../../mini-apps/core/handler-use-cases";
import type {
  HostPortBinder,
  HostPortBindInput,
  Installation,
  InstallationRepository,
  MemberChoiceRepository,
} from "../../mini-apps/core/repositories";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { Membership } from "../../workspaces/core/membership-port";
import {
  createMemoryMembership,
  type MemoryMembership,
} from "../../workspaces/testing/memory-membership";
import { createCronerRecurrence } from "../adapters/croner-recurrence";
import type { InstalledAppsPort } from "../core/installed-apps";
import { createJobRuntime, type TickSweep } from "../core/job-runtime";
import type { JobTxScope } from "../core/job-store";
import { createJobUseCases, EVENT_RATE_WINDOW_MS } from "../core/job-use-cases";
import type {
  JobRuntime,
  JobUseCases,
  PlatformJobHandler,
  PlatformJobHandlers,
  RunRef,
} from "../core/use-case-types";
import { createMemoryJobStore, type MemoryJobStore, scanRows } from "./memory-job-store";

export const logger = createLogger({ name: "jobs-test", level: "silent" });

const CURSOR_KEY_BYTES = 32;
const APP_VERSION = "1.0.0";
const GRANTED_AT = new Date("2026-09-01T00:00:00.000Z");

export type AnyJob = Job<HostPermission, HostPermission>;
export type AnySubscriber = EventSubscriber<HostPermission, HostPermission>;

export interface TestAppOptions {
  readonly jobs?: readonly AnyJob[];
  readonly subscribers?: readonly AnySubscriber[];
  readonly publishes?: readonly string[];
}

/** A catalog app with no operations or resource kinds: only what jobs and events need. */
export function testApp(id: string, options: TestAppOptions = {}): RegisteredMiniApp {
  const subscribers = options.subscribers ?? [];
  return {
    manifest: {
      id,
      name: id,
      shortName: id,
      description: `The ${id} test app.`,
      icon: "item",
      version: APP_VERSION,
      minHostVersion: "0.1.0",
      permissions: { required: [], optional: [] },
      sensitivity: "normal",
      settingsSchema: z.object({}),
      events: {
        publishes: options.publishes ?? [],
        subscribes: subscribers.map((subscriber) => subscriber.event),
      },
      ui: { navLabel: id },
      mcp: { toolsPrefix: id },
      references: {
        contractVersion: REF_CONTRACT_VERSION,
        resourceKinds: [],
        linkKinds: [],
        capabilities: [],
        iconKeys: [],
      },
    },
    operations: [],
    resolver: null,
    embedder: null,
    jobs: options.jobs,
    subscribers,
  };
}

export function installation(
  workspaceId: string,
  app: string,
  grantedBy: string,
  overrides: Partial<Installation> = {},
): Installation {
  return {
    id: crypto.randomUUID(),
    workspaceId,
    app,
    status: "installed",
    audience: "all_members" satisfies MiniAppAudience,
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: [],
    grantedForVersion: APP_VERSION,
    grantedBy,
    grantedAt: GRANTED_AT,
    installedVersion: APP_VERSION,
    installedBy: grantedBy,
    statusChangedAt: GRANTED_AT,
    purgeAfter: null,
    purgedAt: null,
    createdAt: GRANTED_AT,
    updatedAt: GRANTED_AT,
    ...overrides,
  };
}

function catalogOf(apps: readonly RegisteredMiniApp[]): MiniAppCatalog {
  const byId = new Map(apps.map((app) => [app.manifest.id, app]));
  return { list: () => apps, get: (app) => byId.get(app) ?? null };
}

export interface MemoryInstallations {
  readonly repository: InstallationRepository;
  readonly installed: InstalledAppsPort;
  put(row: Installation): void;
}

export function createMemoryInstallations(initial: readonly Installation[]): MemoryInstallations {
  const rows = new Map<string, Installation>();
  const keyOf = (workspaceId: string, app: string) => JSON.stringify([workspaceId, app]);
  const put = (row: Installation) => rows.set(keyOf(row.workspaceId, row.app), row);
  initial.forEach(put);

  const repository: InstallationRepository = {
    async find(workspaceId, app) {
      return rows.get(keyOf(workspaceId, app)) ?? null;
    },
    async listByWorkspace(workspaceId) {
      return [...rows.values()].filter((row) => row.workspaceId === workspaceId);
    },
    async insert(row) {
      const stored = {
        ...row,
        purgeAfter: null,
        purgedAt: null,
        id: crypto.randomUUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      put(stored);
      return stored;
    },
    async update(workspaceId, app, patch) {
      const current = rows.get(keyOf(workspaceId, app));
      if (current === undefined) throw new Error("no installation");
      const next = { ...current, ...patch };
      put(next);
      return next;
    },
    async listPurgeDue() {
      return [];
    },
  };
  return {
    repository,
    installed: {
      async listInstalled(apps, query) {
        const installed = [...rows.values()].filter(
          (row) => row.status === "installed" && apps.includes(row.app),
        );
        return scanRows(installed, (row) => ({ sort: row.workspaceId, id: row.app }), query);
      },
    },
    put,
  };
}

const noChoices: MemberChoiceRepository = {
  find: async () => null,
  listForUser: async () => new Map(),
  upsert: async () => {},
  removeAllForApp: async () => 0,
};

export interface RecordingBinder extends HostPortBinder {
  readonly bound: readonly HostPortBindInput[];
}

/** Binds no ports; records the call context every handler was bound with. */
export function recordingBinder(): RecordingBinder {
  const bound: HostPortBindInput[] = [];
  return {
    bound,
    bind(input) {
      bound.push(input);
      return {
        ports: {},
        permissions: createGrantView(input.granted),
        audit: { record: async () => {} },
        members: { isMember: async () => false },
        release: () => {},
      };
    },
  };
}

export interface JobHarnessOptions {
  readonly apps: readonly RegisteredMiniApp[];
  readonly installations: readonly Installation[];
  readonly memberships: readonly Membership[];
  readonly now: Date;
  readonly maxAttempts?: number;
  readonly limits?: Partial<HostLimits>;
  readonly platform?: Partial<PlatformJobHandlers>;
  readonly sweeps?: readonly TickSweep[];
}

export interface JobHarness {
  readonly store: MemoryJobStore;
  readonly audit: MemoryAuditLog;
  readonly membership: MemoryMembership;
  readonly installs: MemoryInstallations;
  readonly binder: RecordingBinder;
  readonly callerApps: ReturnType<typeof createCallerApps>;
  readonly useCases: JobUseCases;
  readonly runtime: JobRuntime;
  /** Every ref handed to the dispatcher, in order. */
  readonly dispatched: readonly RunRef[];
  setNow(now: Date): void;
}

const unexpectedPlatformRun: PlatformJobHandler = async () => {
  throw new Error("no platform handler in this test");
};

export function createJobHarness(options: JobHarnessOptions): JobHarness {
  let now = options.now;
  const clock = () => now;
  const limits: HostLimits = { ...HOST_LIMITS, ...options.limits };
  const cursorKey = crypto.getRandomValues(new Uint8Array(CURSOR_KEY_BYTES));
  const cursors = createKeysetCursorCodec(Buffer.from(cursorKey).toString("base64"));
  const store = createMemoryJobStore({ cursors, clock });
  const audit = createMemoryAuditLog();
  const membership = createMemoryMembership(options.memberships);
  const installs = createMemoryInstallations(options.installations);
  const binder = recordingBinder();
  const catalog = catalogOf(options.apps);
  const callerApps = createCallerApps({
    catalog,
    membership,
    reads: { installations: installs.repository, choices: noChoices },
  });
  const uow = createMemoryUnitOfWork<JobTxScope>((tx) => ({
    schedules: store.schedules,
    runs: store.runs,
    events: store.events,
    queue: store.queue,
    audit: audit.inTransaction(tx),
  }));
  const dispatched: RunRef[] = [];
  const dispatcher = {
    async dispatch(refs: readonly RunRef[]) {
      dispatched.push(...refs);
      await store.runs.markDispatched(refs, clock());
    },
  };
  const common = { reads: store, uow, failureSink: audit.sink, dispatcher, clock, logger, limits };

  const rateLimiter = memoryRateLimiter({
    limit: limits.eventsPerAppPerHour,
    windowMs: EVENT_RATE_WINDOW_MS,
    now: () => now.getTime(),
  });
  const useCases = createJobUseCases({ ...common, callerApps, cursors, rateLimiter });
  const runtime = createJobRuntime({
    ...common,
    membership,
    catalog,
    installed: installs.installed,
    handlers: createHandlerUseCases({ callerApps, binder }),
    platform: {
      "notify.deliver": options.platform?.["notify.deliver"] ?? unexpectedPlatformRun,
      "files.purge": options.platform?.["files.purge"] ?? unexpectedPlatformRun,
      "backup.run": options.platform?.["backup.run"] ?? unexpectedPlatformRun,
    },
    recurrence: createCronerRecurrence(),
    maxAttempts: options.maxAttempts ?? 1,
    sweeps: options.sweeps,
  });

  return {
    store,
    audit,
    membership,
    installs,
    binder,
    callerApps,
    useCases,
    runtime,
    dispatched,
    setNow(next) {
      now = next;
    },
  };
}
