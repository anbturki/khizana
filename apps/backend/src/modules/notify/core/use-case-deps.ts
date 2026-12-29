import type { KeysetCursorCodec } from "@anbase/db";
import { NotFoundError, UnprocessableError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import type { RateLimiterPort } from "@anbase/rate-limit";
import type { HostLimits } from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { AuditedScope } from "../../audit/core/run-audited";
import type { RunDispatcher, RunQueue } from "../../jobs/core/use-case-types";
import type { GuardedResolver } from "../../references/core/guarded-resolve";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { UnsubscribeTokens } from "./notification-links";
import type { NotificationInbox, NotificationSettings } from "./notification-store";
import type { NotifyingApps, RecipientDirectory } from "./recipient-directory";

/** The window `rateLimiter` must count `notifyPerAppPerHour` sends in. */
export const NOTIFY_RATE_WINDOW_MS = 3_600_000;

export interface NotifyTxScope extends AuditedScope {
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
  /** Joins the unit of work, so a delivery run exists only if its notification does. */
  readonly runs: RunQueue;
}

export interface NotifyUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly apps: NotifyingApps;
  readonly recipients: RecipientDirectory;
  readonly inbox: NotificationInbox;
  readonly settings: NotificationSettings;
  readonly uow: UnitOfWork<NotifyTxScope>;
  readonly failureSink: AuditPort;
  readonly dispatcher: RunDispatcher;
  /** Keyed per workspace and app; allows `notifyPerAppPerHour` per `NOTIFY_RATE_WINDOW_MS`. */
  readonly rateLimiter: RateLimiterPort;
  readonly tokens: UnsubscribeTokens;
  readonly guarded: GuardedResolver;
  readonly cursors: KeysetCursorCodec;
  readonly limits: HostLimits;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Only reached after the membership check, which already refuses an actor with no user. */
export function callerUserId(ctx: CallContext): string {
  const userId = ctx.actor.userId;
  if (userId === null) throw new NotFoundError();
  return userId;
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}
