import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createFsrsAlgorithm } from "../adapters/fsrs-algorithm";
import { createReviewUseCases, type ReviewUseCases } from "../application/review-use-cases";
import { createMemoryReviews, type MemoryReviews } from "./memory-reviews";

export const REVIEW_HARNESS_START = new Date("2026-11-08T00:00:00.000Z");
export const WORKSPACE = "ws-1";
export const APP = "practice";

export interface ReviewHarness {
  readonly useCases: ReviewUseCases;
  readonly store: MemoryReviews;
  readonly audit: MemoryAuditLog;
  advance(ms: number): void;
  ctx(userId?: string, overrides?: Partial<CallContext>): CallContext;
}

export function createReviewHarness(accessibleApps: readonly string[] = [APP]): ReviewHarness {
  let now = REVIEW_HARNESS_START.getTime();
  const store = createMemoryReviews();
  const audit = createMemoryAuditLog();
  const uow = createMemoryUnitOfWork((tx) => ({ reviews: store, audit: audit.inTransaction(tx) }));
  const useCases = createReviewUseCases({
    appAccess: {
      forCaller: async () => ({
        role: "editor",
        accessible: new Set(accessibleApps),
        shown: new Set(accessibleApps),
      }),
    },
    algorithms: { fsrs: createFsrsAlgorithm() },
    reviews: store,
    uow,
    failureSink: audit.sink,
    now: () => new Date(now),
  });
  return {
    useCases,
    store,
    audit,
    advance(ms) {
      now += ms;
    },
    ctx(userId = "user-alice", overrides = {}) {
      return buildCallContext({
        workspaceId: WORKSPACE,
        actor: { kind: "user", id: userId, userId, label: userId },
        ...overrides,
      });
    },
  };
}
