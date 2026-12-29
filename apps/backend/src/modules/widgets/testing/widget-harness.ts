import { createLogger } from "@anbase/logger";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { Membership } from "../../workspaces/core/membership-port";
import { createMemoryMembership } from "../../workspaces/testing/memory-membership";
import {
  createWidgetDataUseCases,
  type WidgetDataUseCases,
} from "../application/widget-data-use-cases";
import type { ReachableApp } from "../application/widget-sources";
import { createWidgetUseCases, type WidgetUseCases } from "../application/widget-use-cases";
import { createFakeWidgetSources, type FakeWidgetSources } from "./fake-widget-sources";
import { createMemoryWidgets, type MemoryWidgets } from "./memory-widgets";

export const WORKSPACE = "ws-home";
export const OTHER_WORKSPACE = "ws-other";
export const USERS = {
  owner: "user-owner",
  editor: "user-editor",
  viewer: "user-viewer",
  outsider: "user-outsider",
} as const;
export const GYM = "gym";
export const PAGE_ID = "11111111-1111-4111-8111-111111111111";
export const SPACE_ID = "22222222-2222-4222-8222-222222222222";

const MEMBERS: readonly Membership[] = [
  { workspaceId: WORKSPACE, userId: USERS.owner, role: "owner" },
  { workspaceId: WORKSPACE, userId: USERS.editor, role: "editor" },
  { workspaceId: WORKSPACE, userId: USERS.viewer, role: "viewer" },
  { workspaceId: OTHER_WORKSPACE, userId: USERS.outsider, role: "owner" },
];

export const GYM_APP: ReachableApp = {
  app: GYM,
  name: "Gym",
  shown: true,
  sensitivity: "normal",
  widgets: [
    {
      key: "sessions_this_week",
      title: "Sessions this week",
      shape: "stat",
      sizes: ["s", "m"],
      operation: "get_week",
      input: {},
      field: "sessions",
    },
  ],
};

export interface WidgetHarness {
  readonly widgets: WidgetUseCases;
  readonly data: WidgetDataUseCases;
  readonly store: MemoryWidgets;
  readonly sources: FakeWidgetSources;
  readonly audit: MemoryAuditLog;
  ctx(userId?: string, workspaceId?: string): CallContext;
}

export interface WidgetHarnessOptions {
  /** Every member opens their home for the first time, so it gets the default. */
  readonly firstVisit?: boolean;
}

/**
 * A home with one installed app (Gym), one live page and one live space to place. Unless
 * `firstVisit` is set, every home is past its first visit and starts with nothing on it.
 */
export function createWidgetHarness(options: WidgetHarnessOptions = {}): WidgetHarness {
  const store = createMemoryWidgets(undefined, options.firstVisit ? [] : MEMBERS);
  const audit = createMemoryAuditLog();
  const sources = createFakeWidgetSources();
  sources.apps.set(GYM, GYM_APP);
  sources.pages.set(PAGE_ID, "Plans");
  sources.spaces.set(SPACE_ID, "Notes");
  const deps = {
    membership: createMemoryMembership(MEMBERS),
    widgets: store,
    uow: createMemoryUnitOfWork((tx) => ({ widgets: store, audit: audit.inTransaction(tx) })),
    sources,
    failureSink: audit.sink,
    now: () => new Date("2026-11-09T09:00:00.000Z"),
    newId: () => crypto.randomUUID(),
    logger: createLogger({ name: "widget-harness", level: "silent" }),
  };
  return {
    widgets: createWidgetUseCases(deps),
    data: createWidgetDataUseCases(deps),
    store,
    sources,
    audit,
    ctx(userId = USERS.editor, workspaceId = WORKSPACE) {
      return buildCallContext({ workspaceId, actor: userActor(userId) });
    },
  };
}
