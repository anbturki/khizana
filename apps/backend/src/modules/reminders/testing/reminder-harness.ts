import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createCronerReminderClock } from "../adapters/croner-reminder-clock";
import type { DeclaredReminder } from "../application/reminder-catalog";
import { createReminderUseCases, type ReminderUseCases } from "../application/reminder-use-cases";
import { createMemoryReminders } from "./memory-reminders";

export const REMINDER_HARNESS_START = new Date("2026-11-08T00:00:00.000Z");
export const WORKSPACE = "ws-1";
export const DAILY: DeclaredReminder = {
  app: "practice",
  key: "daily",
  label: "Daily session",
  defaultTimeOfDay: "09:00",
};

export interface ReminderHarness {
  readonly useCases: ReminderUseCases;
  readonly store: ReturnType<typeof createMemoryReminders>;
  readonly audit: MemoryAuditLog;
  advance(ms: number): void;
  ctx(userId?: string, overrides?: Partial<CallContext>): CallContext;
}

export function createReminderHarness(
  declared: readonly DeclaredReminder[] = [DAILY],
  accessibleApps: readonly string[] = ["practice"],
): ReminderHarness {
  let now = REMINDER_HARNESS_START.getTime();
  const store = createMemoryReminders();
  const audit = createMemoryAuditLog();
  const uow = createMemoryUnitOfWork((tx) => ({
    reminders: store,
    audit: audit.inTransaction(tx),
  }));
  const useCases = createReminderUseCases({
    appAccess: {
      forCaller: async () => ({
        role: "editor",
        accessible: new Set(accessibleApps),
        shown: new Set(accessibleApps),
      }),
    },
    catalog: { declaredFor: async (apps) => declared.filter((d) => apps.includes(d.app)) },
    clock: createCronerReminderClock(),
    reminders: store,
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
