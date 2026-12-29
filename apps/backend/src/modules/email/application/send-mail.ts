import { NotFoundError } from "@anbase/errors";
import type { SendMailOptions, SendMailResult } from "@khizana/host-sdk";
import { ACCESS_MIN_ROLE, type AuditResult, type HostLimits } from "@khizana/shared/host";
import { EMAIL_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditEvent, AuditPort } from "../../audit/core/audit-port";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import {
  allRejected,
  providerQuota,
  quotaReached,
  senderNotAllowed,
  sendFailed,
} from "./email-errors";
import type { MailDomainStore } from "./mail-domain-store";
import { GATEWAY_OUTCOMES, type GatewayResult, type MailGateway } from "./mail-gateway";
import type { ProvisionedDomains } from "./provisioned-domains";
import {
  domainOf,
  LOOP_HEADER,
  LOOP_MARK_UNCHECKED_UNTIL_PARSER_READS_HEADERS,
  recipientsOf,
  type ValidMail,
  validateMail,
  validatePerHourLimit,
} from "./send-rules";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const KEY_PREFIX = "email";
const KEY_SEPARATOR = ":";
const ACCOUNT_KEY = "account";
const AUDIT_SUCCESS = "success" satisfies AuditResult;
const AUDIT_FAILURE = "failure" satisfies AuditResult;

export interface LimiterWindow {
  readonly limit: number;
  readonly windowMs: number;
}

export type QuotaAdmission =
  | { readonly allowed: true; readonly windowStart: Date }
  | { readonly allowed: false; readonly retryAfterMs: number };

/** Admits an amount all at once or not at all, and gives back an amount an action never used. */
export interface QuotaLimiter {
  admitMany(key: string, amount: number): Promise<QuotaAdmission>;
  refund(key: string, amount: number, windowStart: Date): Promise<void>;
}

interface Counted {
  readonly limiter: QuotaLimiter;
  readonly key: string;
  readonly amount: number;
  readonly windowStart: Date;
}

export interface SendMailDeps {
  readonly appAccess: AppAccessPort;
  readonly membership: MembershipPort;
  readonly provisioned: ProvisionedDomains;
  readonly domains: Pick<MailDomainStore, "find">;
  readonly gateway: MailGateway;
  /** A fixed-window limiter shared across isolates, built per window and limit. */
  readonly limiter: (window: LimiterWindow) => QuotaLimiter;
  readonly audit: AuditPort;
  readonly limits: Pick<
    HostLimits,
    "emailSendPerActorPerHour" | "emailSendPerWorkspacePerDay" | "emailRecipientsPerMessage"
  >;
  /** Recipients per day for every app together, so sign-in mail keeps headroom on the account. */
  readonly accountDailyBudget: number;
  readonly clock: () => Date;
}

type GatewayFailure = Exclude<GatewayResult, { outcome: typeof GATEWAY_OUTCOMES.sent }>;
type SendAuditEntry = Pick<AuditEvent, "action" | "result" | "reason" | "summary">;

function rejectedCountOf(result: GatewayFailure): number | null {
  if (result.outcome === GATEWAY_OUTCOMES.allRejected) return result.rejected;
  return null;
}

function rateKey(...parts: readonly string[]): string {
  return [KEY_PREFIX, ...parts].join(KEY_SEPARATOR);
}

async function refundAll(counted: readonly Counted[]): Promise<void> {
  for (const entry of counted) {
    await entry.limiter.refund(entry.key, entry.amount, entry.windowStart);
  }
}

/** Counts every quota or none: a refusal gives back what the earlier quotas already took. */
async function admitAll(
  wanted: readonly Omit<Counted, "windowStart">[],
): Promise<readonly Counted[]> {
  const counted: Counted[] = [];
  for (const entry of wanted) {
    const admission = await entry.limiter.admitMany(entry.key, entry.amount);
    if (!admission.allowed) {
      await refundAll(counted);
      throw quotaReached(admission.retryAfterMs);
    }
    counted.push({ ...entry, windowStart: admission.windowStart });
  }
  return counted;
}

/** Sends an app's mail from a domain it claimed; the token is account-wide, so this is the only guard. */
export function createSendMail(deps: SendMailDeps) {
  const { limits } = deps;
  const workspaceDaily = deps.limiter({
    limit: limits.emailSendPerWorkspacePerDay,
    windowMs: DAY_MS,
  });
  const accountDaily = deps.limiter({ limit: deps.accountDailyBudget, windowMs: DAY_MS });

  async function requireSender(ctx: CallContext, app: string, mail: ValidMail): Promise<string> {
    const fromDomain = domainOf(mail.from.address);
    const row = await deps.domains.find(fromDomain);
    const held = row !== null && row.workspaceId === ctx.workspaceId && row.app === app;
    if (!held || !row.sendingReady) throw senderNotAllowed();
    const provisioned = await deps.provisioned.isProvisioned(fromDomain, ctx.workspaceId);
    if (!provisioned) throw senderNotAllowed();
    return fromDomain;
  }

  /** The hourly count stays after a failed send, so a failing app cannot retry without limit. */
  async function admit(ctx: CallContext, app: string, perHourLimit: number, recipients: number) {
    const hourly = deps.limiter({
      limit: Math.min(perHourLimit, limits.emailSendPerActorPerHour),
      windowMs: HOUR_MS,
    });
    const counted = await admitAll([
      { limiter: hourly, key: rateKey(ctx.workspaceId, app, ctx.actor.id), amount: 1 },
      { limiter: workspaceDaily, key: rateKey(ctx.workspaceId), amount: recipients },
      { limiter: accountDaily, key: rateKey(ACCOUNT_KEY), amount: recipients },
    ]);
    return { daily: counted.slice(1) };
  }

  async function record(ctx: CallContext, app: string, entry: SendAuditEntry): Promise<void> {
    await deps.audit.append({
      ...entry,
      workspaceId: ctx.workspaceId,
      actor: ctx.actor,
      app,
      target: null,
      source: ctx.source,
      requestId: ctx.requestId,
      occurredAt: deps.clock(),
    });
  }

  function failureOf(result: GatewayFailure) {
    switch (result.outcome) {
      case GATEWAY_OUTCOMES.quota:
        return providerQuota();
      case GATEWAY_OUTCOMES.failed:
        return sendFailed();
      case GATEWAY_OUTCOMES.allRejected:
        return allRejected();
    }
  }

  async function send(
    ctx: CallContext,
    app: string,
    input: unknown,
    options: SendMailOptions,
  ): Promise<SendMailResult> {
    await requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.write);
    const access = await deps.appAccess.forCaller(ctx);
    if (!access.accessible.has(app)) throw new NotFoundError();
    const perHourLimit = validatePerHourLimit(options.perHourLimit);
    const mail = validateMail(input, limits);
    const fromDomain = await requireSender(ctx, app, mail);
    const recipients = recipientsOf(mail);
    const quota = await admit(ctx, app, perHourLimit, recipients.length);

    const result = await deps.gateway.send({
      ...mail,
      headers: { ...mail.headers, [LOOP_HEADER]: LOOP_MARK_UNCHECKED_UNTIL_PARSER_READS_HEADERS },
    });
    const counts = { app, fromDomain, recipientCount: recipients.length };
    if (result.outcome !== GATEWAY_OUTCOMES.sent) {
      await refundAll(quota.daily);
      const error = failureOf(result);
      await record(ctx, app, {
        action: EMAIL_AUDIT_ACTIONS.sendFailed,
        result: AUDIT_FAILURE,
        reason: error.code,
        summary: { ...counts, rejectedCount: rejectedCountOf(result), messageId: null },
      });
      throw error;
    }
    await record(ctx, app, {
      action: EMAIL_AUDIT_ACTIONS.sent,
      result: AUDIT_SUCCESS,
      reason: null,
      summary: { ...counts, rejectedCount: result.rejected.length, messageId: result.messageId },
    });
    return { messageId: result.messageId, accepted: result.accepted, rejected: result.rejected };
  }

  return { send };
}

export type SendMail = ReturnType<typeof createSendMail>;
