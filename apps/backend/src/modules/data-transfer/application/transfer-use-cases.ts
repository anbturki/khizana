import { NotFoundError, UnauthenticatedError } from "@anbase/errors";
import {
  DATA_TRANSFER_LIMITS,
  type OperationAccess,
  PLATFORM_APP,
  TRANSFER_FORMAT,
  TRANSFER_VERSION,
} from "@khizana/shared/host";
import { z } from "zod";
import { DATA_TRANSFER_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited } from "../../audit/core/run-audited";
import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import type { OperationResult } from "../../mini-apps/core/operation-use-cases";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { toValidationIssues } from "../../shared/validation-issues";
import { canonicalJson, JsonTooDeepError, sha256Hex } from "./canonical-json";
import { badFormat, badResult, invalidItems, tooLarge } from "./transfer-errors";
import type { ImportRunRepository, TransferTxScope } from "./transfer-store";

export const TRANSFER_KINDS = { imports: "imports", exports: "exports" } as const;
export type TransferKind = (typeof TRANSFER_KINDS)[keyof typeof TRANSFER_KINDS];

/** One transfer resolved to what the host checks and runs, whoever owns it. */
export interface ResolvedTransfer {
  readonly access: OperationAccess;
  /** Checks an import's `{ items }` before anything is written. */
  readonly input: z.ZodType;
  run(ctx: CallContext, input: unknown): Promise<unknown>;
}

/** A transfer of the host's own data (pages), run in place of an app's operation. */
export interface HostedTransfer extends ResolvedTransfer {
  readonly app: string;
  readonly kind: TransferKind;
  readonly id: string;
}

/** Throws unless the caller reaches the app at this level; checked before anything else, repeats included. */
export interface TransferAccess {
  check(ctx: CallContext, app: string, access: OperationAccess): Promise<void>;
}

const TARGET_KIND = "data_transfer";
const EMPTY_INPUT = {};

const envelopeSchema = z.object({
  format: z.literal(TRANSFER_FORMAT),
  version: z.literal(TRANSFER_VERSION),
  items: z.array(z.unknown()),
});

const dataItem = z.json();
const exportOutputSchema = z.object({ items: z.array(dataItem) });

export type DataItem = z.output<typeof dataItem>;
const importOutputSchema = z.object({
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
});

export type ImportCounts = z.output<typeof importOutputSchema>;

export interface DataFile {
  readonly format: typeof TRANSFER_FORMAT;
  readonly version: typeof TRANSFER_VERSION;
  readonly app: string;
  readonly transfer: string;
  readonly exportedAt: string;
  readonly items: readonly DataItem[];
}

export interface ImportOutcome extends ImportCounts {
  /** True when the same content was imported before: nothing ran and nothing changed. */
  readonly replayed: boolean;
}

export interface TransferUseCaseDeps {
  readonly catalog: MiniAppCatalog;
  readonly access: TransferAccess;
  /** Runs the app's own operation with the caller's membership, role and grants. */
  readonly operations: {
    invokeOperation(
      ctx: CallContext,
      input: { readonly app: string; readonly operationId: string; readonly input: unknown },
    ): Promise<OperationResult>;
  };
  /** The host's own transfers, found before the catalog's. */
  readonly hosted?: readonly HostedTransfer[];
  readonly runs: ImportRunRepository;
  readonly uow: UnitOfWork<TransferTxScope>;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
}

function canonicalText(items: readonly unknown[]): string {
  try {
    return canonicalJson(items);
  } catch (error) {
    if (error instanceof JsonTooDeepError) throw tooLarge();
    throw error;
  }
}

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

function memberId(ctx: CallContext): string {
  const { userId } = ctx.actor;
  if (userId === null) throw new UnauthenticatedError();
  return userId;
}

/**
 * Moves an app's data in and out as one versioned file. The host owns the envelope, the limits,
 * the up-front check of every item, repeat protection and the audit row; the app's own
 * operations read and write its data and must be all or nothing.
 */
export function createTransferUseCases(deps: TransferUseCaseDeps) {
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };

  function appTransfer(app: string, kind: TransferKind, id: string): ResolvedTransfer {
    const miniApp = deps.catalog.get(app);
    const transfer = miniApp?.manifest.dataTransfer?.[kind].find(
      (candidate) => candidate.id === id,
    );
    if (miniApp === null || transfer === undefined) throw new NotFoundError();
    const operation = miniApp.operations.find(
      (candidate) => candidate.spec.id === transfer.operation,
    );
    if (operation === undefined) throw new NotFoundError();
    return {
      access: operation.spec.access,
      input: operation.spec.input,
      async run(ctx, input) {
        const result = await deps.operations.invokeOperation(ctx, {
          app,
          operationId: transfer.operation,
          input,
        });
        return result.output;
      },
    };
  }

  function transferOf(app: string, kind: TransferKind, id: string): ResolvedTransfer {
    const hosted = (deps.hosted ?? []).find(
      (entry) => entry.app === app && entry.kind === kind && entry.id === id,
    );
    return hosted ?? appTransfer(app, kind, id);
  }

  async function exportData(ctx: CallContext, app: string, exportId: string): Promise<DataFile> {
    const userId = memberId(ctx);
    const transfer = transferOf(app, TRANSFER_KINDS.exports, exportId);
    await deps.access.check(ctx, app, transfer.access);
    const output = await transfer.run(ctx, EMPTY_INPUT);
    const parsed = exportOutputSchema.safeParse(output);
    if (!parsed.success || parsed.data.items.length > DATA_TRANSFER_LIMITS.maxItems)
      throw badResult();
    const call: WorkspaceCall = ctx;
    await runAudited(auditDeps, call, {
      action: DATA_TRANSFER_AUDIT_ACTIONS.exported,
      app: PLATFORM_APP,
      target: { kind: TARGET_KIND, id: `${app}/${exportId}` },
      run: async () =>
        changed(undefined, { summary: { items: parsed.data.items.length, by: userId } }),
    });
    return {
      format: TRANSFER_FORMAT,
      version: TRANSFER_VERSION,
      app,
      transfer: exportId,
      exportedAt: deps.now().toISOString(),
      items: parsed.data.items,
    };
  }

  async function importData(
    ctx: CallContext,
    app: string,
    importId: string,
    file: unknown,
  ): Promise<ImportOutcome> {
    const userId = memberId(ctx);
    const transfer = transferOf(app, TRANSFER_KINDS.imports, importId);
    await deps.access.check(ctx, app, transfer.access);
    const envelope = envelopeSchema.safeParse(file);
    if (!envelope.success) throw badFormat();
    const { items } = envelope.data;
    if (items.length > DATA_TRANSFER_LIMITS.maxItems) throw tooLarge();
    const body = canonicalText(items);
    if (new TextEncoder().encode(body).length > DATA_TRANSFER_LIMITS.maxBytes) throw tooLarge();

    const key = {
      workspaceId: ctx.workspaceId,
      app,
      importer: importId,
      contentSha256: await sha256Hex(body),
    };
    const previous = await deps.runs.find(key);
    if (previous !== null) {
      const counts = importOutputSchema.safeParse(previous.result);
      if (counts.success) return { ...counts.data, replayed: true };
    }

    const checked = transfer.input.safeParse({ items });
    if (!checked.success) throw invalidItems(toValidationIssues(checked.error));

    const counts = importOutputSchema.safeParse(await transfer.run(ctx, checked.data));
    if (!counts.success) throw badResult();

    const call: WorkspaceCall = ctx;
    await runAudited(auditDeps, call, {
      action: DATA_TRANSFER_AUDIT_ACTIONS.imported,
      app: PLATFORM_APP,
      target: { kind: TARGET_KIND, id: `${app}/${importId}` },
      async run(tx) {
        await tx.runs.save({
          ...key,
          itemCount: items.length,
          result: counts.data,
          importedBy: userId,
        });
        return changed(undefined, { summary: { items: items.length, ...counts.data } });
      },
    });
    return { ...counts.data, replayed: false };
  }

  return { exportData, importData };
}

export type TransferUseCases = ReturnType<typeof createTransferUseCases>;
