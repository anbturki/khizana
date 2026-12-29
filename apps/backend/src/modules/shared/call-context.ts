import type { Actor, ResolveContext } from "@khizana/host-sdk";
import type { AuditSource, WorkspaceRole } from "@khizana/shared/host";

export const MINI_APP_SCOPE_ALL = "*";
export type MiniAppScope = typeof MINI_APP_SCOPE_ALL | readonly string[];

export interface CallContext {
  readonly actor: Actor;
  /** Taken from the request and not yet checked: the use case checks membership before using it. */
  readonly workspaceId: string;
  readonly requestId: string;
  readonly source: AuditSource;
  readonly miniAppScope: MiniAppScope;
  /** A job acts as at most this role, whatever the member's own; membership checks apply it. */
  readonly roleCap?: WorkspaceRole;
  /** Set on an event delivery: how many deliveries led to it, carried into what it publishes. */
  readonly eventHops?: number;
}

/** A call before it names a workspace. */
export type Caller = Omit<CallContext, "workspaceId">;

export type ActorResolver = (request: Request) => Promise<Actor | null>;

export function resolveContext(ctx: CallContext, role: WorkspaceRole): ResolveContext {
  return { workspaceId: ctx.workspaceId, actor: ctx.actor, role, requestId: ctx.requestId };
}
