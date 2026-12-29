import { NotFoundError } from "@anbase/errors";
import type {
  DeliveredEvent,
  EventSubscriber,
  HostPermission,
  Job,
  MailReceiver,
  MiniAppContext,
} from "@khizana/host-sdk";
import { PORT_PERMISSIONS } from "@khizana/host-sdk";
import {
  ACCESS_MIN_ROLE,
  type ActorKind,
  type AuditSource,
  type MiniAppAudience,
  type WorkspaceRole,
} from "@khizana/shared/host";
import {
  type DeliverMailInput,
  deliveryFor,
  MAIL_REJECT_REASON,
  type MailDelivery,
  mailRejected,
} from "../../email/application/inbound-mail";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import { meetsRole } from "../../workspaces/core/membership-port";
import { audienceWithin, canAccess, jobRole } from "./access";
import type { CallerApp, CallerApps, CallerAppsReader } from "./caller-apps";
import { toMiniAppContext } from "./mini-app-context";
import type { HostPortBinder } from "./repositories";

export const HANDLER_OUTCOMES = { ran: "ran", skipped: "skipped", rejected: "rejected" } as const;

export const HANDLER_SKIP_REASONS = {
  memberLeft: "member_left",
  appUnavailable: "app_unavailable",
  handlerMissing: "handler_missing",
  roleTooLow: "role_too_low",
  audienceWider: "audience_wider",
} as const;
export type HandlerSkipReason = (typeof HANDLER_SKIP_REASONS)[keyof typeof HANDLER_SKIP_REASONS];

export const HANDLER_REJECT_REASONS = { invalidInput: "invalid_input" } as const;
export type HandlerRejectReason =
  (typeof HANDLER_REJECT_REASONS)[keyof typeof HANDLER_REJECT_REASONS];

interface HandlerSkipped {
  readonly outcome: typeof HANDLER_OUTCOMES.skipped;
  readonly reason: HandlerSkipReason;
}

export type HandlerResult =
  | { readonly outcome: typeof HANDLER_OUTCOMES.ran }
  | HandlerSkipped
  | { readonly outcome: typeof HANDLER_OUTCOMES.rejected; readonly reason: HandlerRejectReason };

export interface InvokeJobInput {
  readonly app: string;
  readonly job: string;
  /** Checked against the job's input schema here, at run time. */
  readonly input: unknown;
}

export interface DeliverEventInput {
  /** The subscribing app. */
  readonly app: string;
  readonly event: DeliveredEvent;
  /** The publisher's audience when it published: a subscriber seen more widely is skipped. */
  readonly publisherAudience: MiniAppAudience;
}

export interface HandlerUseCaseDeps {
  readonly callerApps: CallerAppsReader;
  readonly binder: HostPortBinder;
}

export type CallableJob = Job<never, HostPermission>;
type CallableSubscriber = EventSubscriber<never, HostPermission>;
type CallableMailReceiver = MailReceiver<never, HostPermission>;

interface Prepared {
  readonly callerApp: CallerApp;
  readonly role: WorkspaceRole;
  /** Scoped to the apps the capped role may open, so every port call is checked against it. */
  readonly ctx: CallContext;
}

const JOB_MIN_ROLE = ACCESS_MIN_ROLE.write;
const RAN: HandlerResult = { outcome: HANDLER_OUTCOMES.ran };
const EMAIL_RECEIVE = PORT_PERMISSIONS.emailReceive;
const EMAIL_SOURCE = "email" satisfies AuditSource;
const SYSTEM_ACTOR_KIND = "system" satisfies ActorKind;
const MAILBOX_UNAVAILABLE = mailRejected(MAIL_REJECT_REASON.mailboxUnavailable);

function mailCallContext(workspaceId: string, runAs: string, requestId: string): CallContext {
  return {
    actor: { kind: SYSTEM_ACTOR_KIND, id: "host.email-in", userId: runAs, label: "Email in" },
    workspaceId,
    requestId,
    source: EMAIL_SOURCE,
    miniAppScope: MINI_APP_SCOPE_ALL,
  };
}

function skipped(reason: HandlerSkipReason): HandlerSkipped {
  return { outcome: HANDLER_OUTCOMES.skipped, reason };
}

function scopeFor(ctx: CallContext, loaded: CallerApps, role: WorkspaceRole): readonly string[] {
  const admitted = loaded.apps.filter((app) =>
    canAccess({
      status: app.status,
      audience: app.installation.audience,
      role,
      app: app.installation.app,
      scope: ctx.miniAppScope,
    }),
  );
  return admitted.map((app) => app.installation.app);
}

/**
 * Runs an app's job or event subscriber for a job principal. Membership and app access are
 * checked again at run time; what no longer holds is skipped, never run.
 */
export function createHandlerUseCases(deps: HandlerUseCaseDeps) {
  const { callerApps, binder } = deps;

  async function loadCaller(ctx: CallContext): Promise<CallerApps | null> {
    try {
      return await callerApps.load(ctx);
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  async function prepare(ctx: CallContext, app: string): Promise<Prepared | HandlerSkipped> {
    const loaded = await loadCaller(ctx);
    if (loaded === null) return skipped(HANDLER_SKIP_REASONS.memberLeft);
    const callerApp = loaded.apps.find((candidate) => candidate.installation.app === app);
    if (callerApp === undefined || !callerApp.accessible) {
      return skipped(HANDLER_SKIP_REASONS.appUnavailable);
    }
    const role = jobRole(loaded.membership.role, callerApp.installation.audience);
    if (!meetsRole(role, JOB_MIN_ROLE)) return skipped(HANDLER_SKIP_REASONS.roleTooLow);
    const scoped: CallContext = {
      ...ctx,
      miniAppScope: scopeFor(ctx, loaded, role),
      roleCap: role,
    };
    return { callerApp, role, ctx: scoped };
  }

  async function withBinding<T>(
    prepared: Prepared,
    work: (context: MiniAppContext<never, HostPermission>) => Promise<T>,
  ): Promise<T> {
    const { installation, miniApp } = prepared.callerApp;
    const binding = binder.bind({
      granted: installation.grantedPermissions,
      manifest: miniApp.manifest,
      ctx: prepared.ctx,
    });
    try {
      return await work(toMiniAppContext(prepared.ctx, prepared.role, prepared.callerApp, binding));
    } finally {
      binding.release();
    }
  }

  async function runBound(
    prepared: Prepared,
    work: (context: MiniAppContext<never, HostPermission>) => Promise<void>,
  ): Promise<HandlerResult> {
    await withBinding(prepared, work);
    return RAN;
  }

  async function invokeJob(ctx: CallContext, input: InvokeJobInput): Promise<HandlerResult> {
    const prepared = await prepare(ctx, input.app);
    if ("outcome" in prepared) return prepared;
    const jobs: readonly CallableJob[] = prepared.callerApp.miniApp.jobs ?? [];
    const job = jobs.find((candidate) => candidate.spec.id === input.job);
    if (job === undefined) return skipped(HANDLER_SKIP_REASONS.handlerMissing);
    const parsed = job.spec.input.safeParse(input.input);
    if (!parsed.success) {
      return { outcome: HANDLER_OUTCOMES.rejected, reason: HANDLER_REJECT_REASONS.invalidInput };
    }
    return runBound(prepared, (context) => job.handle(context, parsed.data));
  }

  async function deliverEvent(ctx: CallContext, input: DeliverEventInput): Promise<HandlerResult> {
    const prepared = await prepare(ctx, input.app);
    if ("outcome" in prepared) return prepared;
    const subscriberAudience = prepared.callerApp.installation.audience;
    if (!audienceWithin(subscriberAudience, input.publisherAudience)) {
      return skipped(HANDLER_SKIP_REASONS.audienceWider);
    }
    const subscribers: readonly CallableSubscriber[] = prepared.callerApp.miniApp.subscribers ?? [];
    const subscriber = subscribers.find((candidate) => candidate.event === input.event.name);
    if (subscriber === undefined) return skipped(HANDLER_SKIP_REASONS.handlerMissing);
    return runBound(prepared, (context) => subscriber.handle(context, input.event));
  }

  /** Runs the app once; an exception from it propagates out of `receiveInboundMail`. */
  async function deliverMail(input: DeliverMailInput): Promise<MailDelivery> {
    const { route } = input;
    const ctx = mailCallContext(route.workspaceId, route.runAs, input.requestId);
    const prepared = await prepare(ctx, route.app);
    if ("outcome" in prepared) return MAILBOX_UNAVAILABLE;
    const { installation, miniApp } = prepared.callerApp;
    const receiver: CallableMailReceiver | undefined = miniApp.mailReceiver;
    const granted = installation.grantedPermissions.includes(EMAIL_RECEIVE);
    if (receiver === undefined || !granted) return MAILBOX_UNAVAILABLE;
    const result: unknown = await withBinding(prepared, (context) =>
      receiver.handle(context, input.mail),
    );
    return deliveryFor(result);
  }

  return { invokeJob, deliverEvent, deliverMail };
}

export type HandlerUseCases = ReturnType<typeof createHandlerUseCases>;
