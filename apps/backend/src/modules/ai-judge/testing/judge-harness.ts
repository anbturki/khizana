import { memoryRateLimiter } from "@anbase/rate-limit";
import { AI_JUDGE_LIMITS } from "@khizana/shared/host";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { JudgeRubric } from "../application/ai-judge";
import { createJudgeUseCases, type JudgeUseCases } from "../application/judge-use-cases";
import { createMemorySpend } from "./memory-spend";
import { createScriptedJudge, type ScriptedJudge } from "./scripted-judge";

export const JUDGE_HARNESS_START = new Date("2026-11-08T10:00:00.000Z");
export const WORKSPACE = "ws-1";
export const APP = "practice";
export const RUBRIC: JudgeRubric = {
  id: "reply_structure",
  instructions: "Judge the structure.",
  criteria: [
    { id: "acknowledge", description: "Acknowledges first." },
    { id: "commit", description: "Commits to a next step." },
  ],
};

export interface JudgeHarnessOptions {
  readonly accessibleApps?: readonly string[];
  readonly dailySpendCapMicroUsd?: number;
  readonly globalDailySpendCapMicroUsd?: number;
  readonly perHour?: number;
}

export interface JudgeHarness {
  readonly useCases: JudgeUseCases;
  readonly judge: ScriptedJudge;
  readonly audit: MemoryAuditLog;
  setNow(at: Date): void;
  ctx(userId?: string, overrides?: Partial<CallContext>): CallContext;
}

export function createJudgeHarness(options: JudgeHarnessOptions = {}): JudgeHarness {
  const accessible = options.accessibleApps ?? [APP];
  let now = JUDGE_HARNESS_START.getTime();
  const judge = createScriptedJudge();
  const audit = createMemoryAuditLog();
  const spend = createMemorySpend();
  const uow = createMemoryUnitOfWork((tx) => ({ audit: audit.inTransaction(tx) }));
  const useCases = createJudgeUseCases({
    appAccess: {
      forCaller: async () => ({
        role: "editor",
        accessible: new Set(accessible),
        shown: new Set(accessible),
      }),
    },
    rubrics: { find: (app, id) => (app === APP && id === RUBRIC.id ? RUBRIC : null) },
    judge,
    spend,
    uow,
    failureSink: audit.sink,
    rateLimiter: memoryRateLimiter({
      limit: options.perHour ?? AI_JUDGE_LIMITS.perMemberPerHour,
      windowMs: AI_JUDGE_LIMITS.rateWindowMs,
      now: () => now,
    }),
    dailySpendCapMicroUsd: options.dailySpendCapMicroUsd ?? AI_JUDGE_LIMITS.dailySpendCapMicroUsd,
    globalDailySpendCapMicroUsd:
      options.globalDailySpendCapMicroUsd ?? AI_JUDGE_LIMITS.globalDailySpendCapMicroUsd,
    now: () => new Date(now),
  });
  return {
    useCases,
    judge,
    audit,
    setNow(at) {
      now = at.getTime();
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
