import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { RecordRepository } from "../application/record-store";
import { createRecordUseCases, type RecordUseCases } from "../application/record-use-cases";
import { createMemoryRecords } from "./memory-records";

export const RECORD_HARNESS_START = new Date("2026-11-08T00:00:00.000Z");
export const WORKSPACE = "ws-1";
export const APP = "practice";

export interface RecordHarness {
  readonly useCases: RecordUseCases;
  readonly records: RecordRepository;
  readonly audit: MemoryAuditLog;
  ctx(userId?: string, overrides?: Partial<CallContext>): CallContext;
}

export function createRecordHarness(accessibleApps: readonly string[] = [APP]): RecordHarness {
  const records = createMemoryRecords();
  const audit = createMemoryAuditLog();
  const uow = createMemoryUnitOfWork((tx) => ({ records, audit: audit.inTransaction(tx) }));
  const useCases = createRecordUseCases({
    appAccess: {
      forCaller: async () => ({
        role: "editor",
        accessible: new Set(accessibleApps),
        shown: new Set(accessibleApps),
      }),
    },
    records,
    uow,
    failureSink: audit.sink,
    now: () => RECORD_HARNESS_START,
  });
  return {
    useCases,
    records,
    audit,
    ctx(userId = "user-alice", overrides = {}) {
      return buildCallContext({
        workspaceId: WORKSPACE,
        actor: { kind: "user", id: userId, userId, label: userId },
        ...overrides,
      });
    },
  };
}
