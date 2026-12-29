import { ForbiddenError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import {
  bindOperation,
  defineOperationSpec,
  HOST_SDK_VERSION,
  type HostPermission,
  type MiniAppFactory,
} from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { z } from "zod";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createTransferUseCases, type TransferUseCases } from "../application/transfer-use-cases";
import { createMemoryImportRuns } from "./memory-import-runs";

export const APP = "practice";
export const WORKSPACE = "ws-1";

export const itemSchema = z.object({ id: z.string().min(1), title: z.string().min(1) });
type Item = z.output<typeof itemSchema>;

const importSpec = defineOperationSpec({
  id: "import_items",
  title: "Import items",
  description: "Imports items.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(itemSchema) }),
  output: z.object({ created: z.number(), updated: z.number(), unchanged: z.number() }),
  http: { method: "POST", path: "/items/import" },
});
const exportSpec = defineOperationSpec({
  id: "export_items",
  title: "Export items",
  description: "Exports items.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ items: z.array(itemSchema) }),
  http: { method: "GET", path: "/items/export" },
});

export interface TransferHarness {
  readonly useCases: TransferUseCases;
  readonly audit: MemoryAuditLog;
  /** What the app holds; the import operation writes it, the export operation reads it. */
  readonly stored: Map<string, Item>;
  readonly invocations: string[];
  setRole(role: "viewer" | "editor"): void;
  failImportWith(output: unknown): void;
  ctx(userId?: string, overrides?: Partial<CallContext>): CallContext;
}

export function createTransferHarness(): TransferHarness {
  const stored = new Map<string, Item>();
  const invocations: string[] = [];
  let role: "viewer" | "editor" = "editor";
  let forcedImportOutput: unknown;

  const base = createFixtureMiniApp({
    id: APP,
    pingCommand: "ping_practice",
    dataTransfer: {
      imports: [{ id: "items", label: "Items", operation: "import_items" }],
      exports: [{ id: "items", label: "Items", operation: "export_items" }],
    },
  });
  const factory: MiniAppFactory<HostPermission, HostPermission> = (infra) => {
    const app = base(infra);
    return {
      ...app,
      operations: [
        ...app.operations,
        bindOperation(importSpec, {
          handle: async () => ({ created: 0, updated: 0, unchanged: 0 }),
        }),
        bindOperation(exportSpec, { handle: async () => ({ items: [] }) }),
      ],
    };
  };
  const catalog = createStaticCatalog(
    [factory],
    { logger: createLogger({ name: "transfer-test", level: "silent" }), clock: () => new Date(0) },
    HOST_SDK_VERSION,
  );

  const audit = createMemoryAuditLog();
  const runs = createMemoryImportRuns();
  const useCases = createTransferUseCases({
    catalog,
    access: {
      async check(_ctx, _app, access) {
        if (access === "write" && role === "viewer") throw new ForbiddenError();
      },
    },
    operations: {
      async invokeOperation(_ctx, { operationId, input }) {
        invocations.push(operationId);
        if (operationId === "export_items")
          return { output: { items: [...stored.values()] }, refs: [] };
        if (forcedImportOutput !== undefined) return { output: forcedImportOutput, refs: [] };
        const { items } = importSpec.input.parse(input);
        let created = 0;
        let updated = 0;
        let unchanged = 0;
        for (const item of items) {
          const existing = stored.get(item.id);
          if (existing === undefined) created += 1;
          else if (existing.title === item.title) unchanged += 1;
          else updated += 1;
          stored.set(item.id, item);
        }
        return { output: { created, updated, unchanged }, refs: [] };
      },
    },
    runs,
    uow: createMemoryUnitOfWork((tx) => ({
      runs,
      audit: audit.inTransaction(tx),
    })),
    failureSink: audit.sink,
    now: () => new Date("2026-11-08T10:00:00.000Z"),
  });
  return {
    useCases,
    audit,
    stored,
    invocations,
    setRole(next) {
      role = next;
    },
    failImportWith(output) {
      forcedImportOutput = output;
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
