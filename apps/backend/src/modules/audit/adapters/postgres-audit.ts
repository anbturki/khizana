import {
  type AuditEventInput,
  createAuditPort,
  type AuditEvent as StoredAuditEvent,
} from "@anbase/audit";
import type { KeysetCursorCodec } from "@anbase/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { auditEvents } from "@khizana/db/schemas";
import {
  ACTOR_KINDS,
  AUDIT_RESULTS,
  AUDIT_SOURCES,
  agentIdentitySchema,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { z } from "zod";
import type { AuditEvent, AuditFeedPort, AuditPort, AuditRecord } from "../core/audit-port";

const METADATA_MAX_BYTES = 16_384;

// A row another writer appended may lack the host's fields: it reads as a successful platform
// change by a system actor labelled with its id, made through the API, rather than breaking the
// whole page.
const FALLBACK_ACTOR_KIND = "system";
const FALLBACK_RESULT = "success";
const FALLBACK_SOURCE = "api";

const storedActorKind = z.enum(ACTOR_KINDS).catch(FALLBACK_ACTOR_KIND);
const storedSource = z.enum(AUDIT_SOURCES).catch(FALLBACK_SOURCE);
const storedMetadata = z.object({
  app: z.string().catch(PLATFORM_APP),
  result: z.enum(AUDIT_RESULTS).catch(FALLBACK_RESULT),
  actorLabel: z.string().optional().catch(undefined),
  agent: agentIdentitySchema.optional().catch(undefined),
});

export interface PostgresAuditLogOptions {
  readonly cursors: KeysetCursorCodec;
  readonly maxPageSize: number;
}

export interface PostgresAuditLog {
  /** Appends through `exec`, so a transaction's rows commit or roll back with it. */
  sink(exec: HostDbExecutor): AuditPort;
  feed(exec: HostDbExecutor): AuditFeedPort;
}

function toStoredInput(event: AuditEvent): AuditEventInput {
  return {
    action: event.action,
    actor: { kind: event.actor.kind, id: event.actor.id },
    targets: event.target === null ? [] : [event.target],
    scopeId: event.workspaceId,
    surface: event.source,
    requestId: event.requestId,
    occurredAt: event.occurredAt,
    metadata: {
      app: event.app,
      result: event.result,
      reason: event.reason,
      actorLabel: event.actor.label,
      actorUserId: event.actor.userId,
      agent: event.actor.agent,
      summary: event.summary,
    },
  };
}

function toRecord(stored: StoredAuditEvent): AuditRecord {
  const metadata = storedMetadata.parse(stored.metadata);
  return {
    id: stored.id,
    occurredAt: stored.occurredAt,
    actor: {
      kind: storedActorKind.parse(stored.actor.kind),
      id: stored.actor.id,
      label: metadata.actorLabel ?? stored.actor.id,
    },
    action: stored.action,
    app: metadata.app,
    target: stored.targets[0] ?? null,
    result: metadata.result,
    source: storedSource.parse(stored.surface),
    agent: metadata.agent ?? null,
  };
}

/** The audit table from `@anbase/audit`, scoped by workspace. */
export function createPostgresAuditLog(options: PostgresAuditLogOptions): PostgresAuditLog {
  const portOn = (exec: HostDbExecutor) =>
    createAuditPort({
      adapter: "drizzle-postgres",
      options: {
        db: exec,
        table: auditEvents,
        cursorCodec: options.cursors,
        maxPageSize: options.maxPageSize,
      },
      metadataMaxBytes: METADATA_MAX_BYTES,
    });

  return {
    sink(exec) {
      const port = portOn(exec);
      return { append: (event) => port.append(toStoredInput(event)) };
    },
    feed(exec) {
      const port = portOn(exec);
      return {
        async list({ workspaceId, cursor, limit }) {
          const page = await port.list({ scopeId: workspaceId, cursor, limit });
          return { ...page, items: page.items.map(toRecord) };
        },
      };
    },
  };
}
