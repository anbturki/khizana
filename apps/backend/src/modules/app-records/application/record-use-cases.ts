import {
  ConflictError,
  type JsonValue,
  NotFoundError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import type { MiniAppRecordReader, ResolveContext } from "@khizana/host-sdk";
import {
  APP_RECORD_ERROR_CODES,
  APP_RECORD_LIMITS,
  APP_RECORD_NAME_PATTERN,
  APP_RECORD_SCOPE,
  APP_RECORD_SCOPES,
  type AppRecordScope,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { RECORD_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type {
  RecordCollection,
  RecordKey,
  RecordRepository,
  RecordTxScope,
  StoredRecord,
} from "./record-store";

const TARGET_KIND = "app_record";
const WORKSPACE_OWNER = "";

interface RecordPageRequest {
  readonly limit?: number;
  readonly after?: string;
}

export interface RecordView {
  readonly collection: string;
  readonly id: string;
  readonly scope: AppRecordScope;
  readonly data: JsonValue;
  readonly version: number;
  readonly updatedAt: Date;
}

export interface RecordPageView {
  readonly records: readonly RecordView[];
  readonly next: string | null;
}

export interface RecordWriteInput {
  readonly scope: AppRecordScope;
  readonly collection: string;
  readonly id: string;
  readonly data: JsonValue;
  readonly expectedVersion?: number;
}

export interface RecordUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly records: RecordRepository;
  readonly uow: UnitOfWork<RecordTxScope>;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
}

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

const textEncoder = new TextEncoder();

function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

function checkName(path: string, value: string): void {
  if (!APP_RECORD_NAME_PATTERN.test(value)) throw invalid(path, "Not a valid name.");
}

function checkScope(scope: AppRecordScope): void {
  if (!APP_RECORD_SCOPES.includes(scope)) throw invalid("scope", "Not a valid scope.");
}

function checkSize(data: JsonValue): void {
  const bytes = textEncoder.encode(JSON.stringify(data)).length;
  if (bytes <= APP_RECORD_LIMITS.maxBytes) return;
  throw new UnprocessableError(
    [{ path: "data", message: `A record is at most ${APP_RECORD_LIMITS.maxBytes} bytes.` }],
    "Validation failed.",
    undefined,
    APP_RECORD_ERROR_CODES.tooLarge,
  );
}

async function checkQuota(records: RecordRepository, key: RecordKey, app: string): Promise<void> {
  if ((await records.find(key)) !== null) return;
  if ((await records.countForApp(key.workspaceId, app)) < APP_RECORD_LIMITS.maxPerApp) return;
  throw new UnprocessableError(
    [
      {
        path: "collection",
        message: `An app holds at most ${APP_RECORD_LIMITS.maxPerApp} records.`,
      },
    ],
    "Validation failed.",
    undefined,
    APP_RECORD_ERROR_CODES.quotaExceeded,
  );
}

function versionConflict(): ConflictError {
  return new ConflictError(
    "The record changed since it was read.",
    undefined,
    APP_RECORD_ERROR_CODES.versionConflict,
  );
}

function toView(record: StoredRecord): RecordView {
  const { collection, id, scope, data, version, updatedAt } = record;
  return { collection, id, scope, data, version, updatedAt };
}

/** An app's own documents, always inside the caller's workspace and, for member records, the caller. */
export function createRecordUseCases(deps: RecordUseCaseDeps) {
  const { appAccess, records } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };

  async function collectionFor(
    ctx: CallContext,
    app: string,
    scope: AppRecordScope,
    collection: string,
  ): Promise<RecordCollection> {
    checkScope(scope);
    checkName("collection", collection);
    const access = await appAccess.forCaller(ctx);
    if (!access.accessible.has(app)) throw new NotFoundError();
    const { userId } = ctx.actor;
    if (scope === APP_RECORD_SCOPE.member && userId === null) throw new UnauthenticatedError();
    const ownerId =
      scope === APP_RECORD_SCOPE.member ? (userId ?? WORKSPACE_OWNER) : WORKSPACE_OWNER;
    return { workspaceId: ctx.workspaceId, app, collection, scope, ownerId };
  }

  async function keyFor(
    ctx: CallContext,
    app: string,
    scope: AppRecordScope,
    collection: string,
    id: string,
  ): Promise<RecordKey> {
    checkName("id", id);
    return { ...(await collectionFor(ctx, app, scope, collection)), id };
  }

  function target(app: string, key: RecordKey) {
    return { kind: TARGET_KIND, id: `${app}/${key.collection}/${key.id}` };
  }

  async function get(
    ctx: CallContext,
    app: string,
    scope: AppRecordScope,
    collection: string,
    id: string,
  ): Promise<RecordView | null> {
    const found = await records.find(await keyFor(ctx, app, scope, collection, id));
    return found ? toView(found) : null;
  }

  async function put(ctx: CallContext, app: string, input: RecordWriteInput): Promise<RecordView> {
    const key = await keyFor(ctx, app, input.scope, input.collection, input.id);
    checkSize(input.data);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: RECORD_AUDIT_ACTIONS.written,
      app: PLATFORM_APP,
      target: target(app, key),
      async run(tx) {
        await checkQuota(tx.records, key, app);
        const stored = await tx.records.write(key, input.data, input.expectedVersion, deps.now());
        if (stored === null) throw versionConflict();
        return changed(toView(stored), {
          summary: { scope: input.scope, version: stored.version },
        });
      },
    });
  }

  async function remove(
    ctx: CallContext,
    app: string,
    scope: AppRecordScope,
    collection: string,
    id: string,
    expectedVersion?: number,
  ): Promise<boolean> {
    const key = await keyFor(ctx, app, scope, collection, id);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: RECORD_AUDIT_ACTIONS.deleted,
      app: PLATFORM_APP,
      target: target(app, key),
      async run(tx) {
        if (await tx.records.remove(key, expectedVersion)) {
          return changed(true, { summary: { scope } });
        }
        const stale = expectedVersion !== undefined && (await tx.records.find(key)) !== null;
        if (stale) throw versionConflict();
        return unchanged(false);
      },
    });
  }

  async function list(
    ctx: CallContext,
    app: string,
    scope: AppRecordScope,
    collection: string,
    page: RecordPageRequest = {},
  ): Promise<RecordPageView> {
    return readPage(records, await collectionFor(ctx, app, scope, collection), page);
  }

  return { get, put, remove, list };
}

async function readPage(
  records: RecordRepository,
  where: RecordCollection,
  page: RecordPageRequest,
): Promise<RecordPageView> {
  const size = Math.max(
    1,
    Math.min(
      page.limit ?? APP_RECORD_LIMITS.listDefaultPageSize,
      APP_RECORD_LIMITS.listMaxPageSize,
    ),
  );
  const rows = await records.list(where, size + 1, page.after);
  const shown = rows.slice(0, size);
  const last = shown.at(-1);
  const next = rows.length > size && last !== undefined ? last.id : null;
  return { records: shown.map(toView), next };
}

/**
 * Read-only records for an app's reference resolver. The guarded resolver only asks an app the
 * caller may open, so this binds the workspace and member and checks nothing else.
 */
export function createResolverRecords(records: RecordRepository) {
  return (ctx: ResolveContext, app: string): MiniAppRecordReader => {
    function where(scope: AppRecordScope, collection: string): RecordCollection | null {
      const ownerId = scope === APP_RECORD_SCOPE.member ? ctx.actor.userId : WORKSPACE_OWNER;
      const named = APP_RECORD_NAME_PATTERN.test(collection);
      if (!named || ownerId === null) return null;
      return { workspaceId: ctx.workspaceId, app, collection, scope, ownerId };
    }
    return {
      async get(scope, collection, id) {
        const at = where(scope, collection);
        if (at === null || !APP_RECORD_NAME_PATTERN.test(id)) return null;
        const found = await records.find({ ...at, id });
        return found === null ? null : toView(found);
      },
      async list(scope, collection, page = {}) {
        const at = where(scope, collection);
        if (at === null) return { records: [], next: null };
        return readPage(records, at, page);
      },
    };
  };
}

export type RecordUseCases = ReturnType<typeof createRecordUseCases>;
