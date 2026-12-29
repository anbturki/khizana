import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { Membership } from "../../workspaces/core/membership-port";
import { createMemoryMembership } from "../../workspaces/testing/memory-membership";
import { createMdastPageMarkdown } from "../adapters/mdast-page-markdown";
import { PAGE_KIND_ADAPTERS } from "../adapters/page-kinds";
import type { PageDerivedData } from "../application/page-derived";
import { createPageUseCases, type PageUseCases } from "../application/page-use-cases";
import { createSpaceUseCases, type SpaceUseCases } from "../application/space-use-cases";
import { createMemoryPages } from "./memory-pages";
import { noSectionSearch } from "./no-section-search";
import { createRecordingDerived, type RecordingDerived } from "./recording-derived";

export const PAGE_HARNESS_START = new Date("2026-11-09T09:00:00.000Z");
export const WORKSPACE = "ws-pages";
export const OTHER_WORKSPACE = "ws-other";
export const USERS = {
  owner: "user-owner",
  editor: "user-editor",
  viewer: "user-viewer",
  outsider: "user-outsider",
} as const;

const MEMBERS: readonly Membership[] = [
  { workspaceId: WORKSPACE, userId: USERS.owner, role: "owner" },
  { workspaceId: WORKSPACE, userId: USERS.editor, role: "editor" },
  { workspaceId: WORKSPACE, userId: USERS.viewer, role: "viewer" },
  { workspaceId: OTHER_WORKSPACE, userId: USERS.outsider, role: "owner" },
];

export interface PageHarness {
  readonly pages: PageUseCases;
  readonly spaces: SpaceUseCases;
  readonly store: ReturnType<typeof createMemoryPages>;
  readonly audit: MemoryAuditLog;
  readonly derived: RecordingDerived;
  advance(ms: number): void;
  ctx(userId?: string, workspaceId?: string): CallContext;
}

export interface PageHarnessOptions {
  /** Wraps the recording port, for a test that needs the derived step to fail. */
  readonly wrapDerived?: (recording: PageDerivedData) => PageDerivedData;
}

export function createPageHarness(options: PageHarnessOptions = {}): PageHarness {
  let now = PAGE_HARNESS_START.getTime();
  const clock = () => new Date(now);
  const store = createMemoryPages(clock);
  const audit = createMemoryAuditLog();
  const membership = createMemoryMembership(MEMBERS);
  const derived = createRecordingDerived();
  const uow = createMemoryUnitOfWork((tx) => ({ pages: store, audit: audit.inTransaction(tx) }));
  const deps = {
    membership,
    pages: store,
    uow,
    failureSink: audit.sink,
    now: clock,
    newId: () => crypto.randomUUID(),
    derived: options.wrapDerived?.(derived) ?? derived,
    markdown: createMdastPageMarkdown(),
    sectionSearch: noSectionSearch,
    kinds: PAGE_KIND_ADAPTERS,
  };
  return {
    pages: createPageUseCases(deps),
    spaces: createSpaceUseCases(deps),
    store,
    audit,
    derived,
    advance(ms) {
      now += ms;
    },
    ctx(userId = USERS.editor, workspaceId = WORKSPACE) {
      return buildCallContext({ workspaceId, actor: userActor(userId) });
    },
  };
}
