import type { KeysetPage } from "@anbase/db";
import type { Actor, AuditSummary } from "@khizana/host-sdk";
import type { AgentIdentity, AuditResult, AuditSource } from "@khizana/shared/host";

export const AUDIT_SINK_KINDS = ["postgres"] as const;
export type AuditSinkKind = (typeof AUDIT_SINK_KINDS)[number];

export interface AuditTarget {
  readonly kind: string;
  readonly id: string;
}

export interface AuditEvent {
  readonly workspaceId: string | null;
  readonly actor: Actor;
  readonly action: string;
  /** `platform` or the id of the app that owns the target. */
  readonly app: string;
  readonly target: AuditTarget | null;
  readonly result: AuditResult;
  readonly reason: string | null;
  readonly source: AuditSource;
  readonly requestId: string;
  readonly occurredAt: Date;
  readonly summary: AuditSummary;
}

export interface AuditPort {
  append(event: AuditEvent): Promise<void>;
}

/**
 * What a member may see of one audit event: no reason, summary or request id. `agent` is what an
 * MCP client reported about itself, null when it reported nothing.
 */
export interface AuditRecord {
  readonly id: string;
  readonly occurredAt: Date;
  readonly actor: Pick<Actor, "kind" | "id" | "label">;
  readonly action: string;
  readonly app: string;
  readonly target: AuditTarget | null;
  readonly result: AuditResult;
  readonly source: AuditSource;
  readonly agent: AgentIdentity | null;
}

export interface AuditFeedQuery {
  readonly workspaceId: string;
  readonly cursor?: string;
  readonly limit: number;
}

export interface AuditFeedPort {
  /** Newest first, one workspace only. */
  list(query: AuditFeedQuery): Promise<KeysetPage<AuditRecord>>;
}
