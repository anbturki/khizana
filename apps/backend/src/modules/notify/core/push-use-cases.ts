import { ConflictError, NotFoundError } from "@anbase/errors";
import {
  isPushServiceEndpoint,
  PLATFORM_APP,
  PUSH_SUBSCRIPTION_LIMITS,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { PUSH_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { type AuditedScope, changed, runAudited } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { isP256PublicKey, isPushAuthSecret } from "./push-keys";
import type { PushSubscriptionRow, PushSubscriptionStore } from "./push-subscriptions";
import { invalid } from "./use-case-deps";

export const PUSH_ERROR_CODES = { endpointTaken: "push.endpoint_taken" } as const;
const PUSH_SUBSCRIPTION_TARGET_KIND = "push_subscription";
const ANY_MEMBER = "viewer" satisfies WorkspaceRole;

export interface PushTxScope extends AuditedScope {
  readonly pushSubscriptions: PushSubscriptionStore;
}

export interface PushUseCaseDeps {
  readonly membership: MembershipPort;
  readonly uow: UnitOfWork<PushTxScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  /** The VAPID public key browsers subscribe with; null leaves push off. */
  readonly publicKey: string | null;
}

export interface PushConfig {
  readonly enabled: boolean;
  readonly publicKey: string | null;
}

export interface SubscribeInput {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
  /** Milliseconds since the epoch, as the browser's PushSubscription reports it. */
  readonly expirationTime: number | null;
  readonly userAgent?: string;
}

export interface PushSubscriptionView {
  readonly id: string;
  readonly endpoint: string;
  readonly userAgent: string | null;
  readonly createdAt: Date;
  readonly lastSuccessAt: Date | null;
}

export interface PushUseCases {
  pushConfig(ctx: CallContext): Promise<PushConfig>;
  /** The caller's own subscriptions in the workspace, oldest first. */
  listPushSubscriptions(ctx: CallContext): Promise<readonly PushSubscriptionView[]>;
  /** The same endpoint again for the same member updates it in place. */
  subscribePush(ctx: CallContext, input: SubscribeInput): Promise<PushSubscriptionView>;
  /** Another member's subscription, or one in another workspace, is not found. */
  revokePushSubscription(ctx: CallContext, subscriptionId: string): Promise<void>;
}

function toView(row: PushSubscriptionRow): PushSubscriptionView {
  return {
    id: row.id,
    endpoint: row.endpoint,
    userAgent: row.userAgent,
    createdAt: row.createdAt,
    lastSuccessAt: row.lastSuccessAt,
  };
}

function target(id: string): AuditTarget {
  return { kind: PUSH_SUBSCRIPTION_TARGET_KIND, id };
}

function endpointTaken(): ConflictError {
  return new ConflictError(
    "This browser is subscribed for another member or workspace.",
    undefined,
    PUSH_ERROR_CODES.endpointTaken,
  );
}

// The host posts to the endpoint, so anything but a known push service would let a member aim it
// at an arbitrary server.
function requirePushService(endpoint: string): void {
  if (isPushServiceEndpoint(endpoint)) return;
  throw invalid("endpoint", "Not a Web Push service endpoint.");
}

function requireKeys(keys: SubscribeInput["keys"]): void {
  if (!isP256PublicKey(keys.p256dh)) {
    throw invalid("keys.p256dh", "Not an uncompressed P-256 public key in base64url.");
  }
  if (!isPushAuthSecret(keys.auth)) {
    throw invalid("keys.auth", "Not a 16-byte auth secret in base64url.");
  }
}

function requireRoom(held: readonly PushSubscriptionRow[], endpoint: string): void {
  if (held.some((row) => row.endpoint === endpoint)) return;
  if (held.length < PUSH_SUBSCRIPTION_LIMITS.perMember) return;
  const message = `At most ${PUSH_SUBSCRIPTION_LIMITS.perMember} subscribed browsers; remove one first.`;
  throw invalid("endpoint", message);
}

/** A member's own browsers subscribed to Web Push in one workspace. */
export function createPushUseCases(deps: PushUseCaseDeps): PushUseCases {
  const { membership, publicKey } = deps;
  const audited = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  async function pushConfig(ctx: CallContext): Promise<PushConfig> {
    await requireMember(membership, ctx, ANY_MEMBER);
    return { enabled: publicKey !== null, publicKey };
  }

  async function listPushSubscriptions(ctx: CallContext) {
    const member = await requireMember(membership, ctx, ANY_MEMBER);
    return runAudited(audited, ctx, {
      action: PUSH_AUDIT_ACTIONS.listed,
      app: PLATFORM_APP,
      target: null,
      async run(scope) {
        const rows = await scope.pushSubscriptions.listFor(ctx.workspaceId, member.userId);
        return changed(rows.map(toView), { summary: { count: rows.length } });
      },
    });
  }

  async function subscribePush(ctx: CallContext, input: SubscribeInput) {
    const member = await requireMember(membership, ctx, ANY_MEMBER);
    requirePushService(input.endpoint);
    requireKeys(input.keys);
    const expirationTime = input.expirationTime === null ? null : new Date(input.expirationTime);
    return runAudited(audited, ctx, {
      action: PUSH_AUDIT_ACTIONS.subscribed,
      app: PLATFORM_APP,
      target: null,
      async run(scope) {
        const held = await scope.pushSubscriptions.listFor(ctx.workspaceId, member.userId);
        requireRoom(held, input.endpoint);
        const saved = await scope.pushSubscriptions.save({
          workspaceId: ctx.workspaceId,
          userId: member.userId,
          endpoint: input.endpoint,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          expirationTime,
          userAgent: input.userAgent ?? null,
        });
        if (saved === null) throw endpointTaken();
        return changed(toView(saved), { target: target(saved.id) });
      },
    });
  }

  async function revokePushSubscription(ctx: CallContext, subscriptionId: string) {
    const member = await requireMember(membership, ctx, ANY_MEMBER);
    await runAudited(audited, ctx, {
      action: PUSH_AUDIT_ACTIONS.revoked,
      app: PLATFORM_APP,
      target: target(subscriptionId),
      async run(scope) {
        const removed = await scope.pushSubscriptions.removeOwn(
          ctx.workspaceId,
          member.userId,
          subscriptionId,
        );
        if (!removed) throw new NotFoundError();
        return changed(undefined);
      },
    });
  }

  return { pushConfig, listPushSubscriptions, subscribePush, revokePushSubscription };
}
