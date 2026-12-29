import { NotFoundError, UnauthenticatedError, UnprocessableError } from "@anbase/errors";
import { PLATFORM_APP, TIME_OF_DAY_PATTERN } from "@khizana/shared/host";
import { REMINDER_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext, Caller } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { DeclaredReminder, ReminderCatalog } from "./reminder-catalog";
import type { ReminderClock } from "./reminder-clock";
import type { ReminderRepository, ReminderScope, ReminderSetting } from "./reminder-store";

const DEFAULT_TIME_ZONE = "UTC";
const REMINDER_TARGET_KIND = "reminder";
const MEMBER_TARGET_KIND = "member";

export interface ReminderView extends DeclaredReminder {
  readonly enabled: boolean;
  readonly timeOfDay: string;
  readonly nextFireAt: Date | null;
}

export interface ReminderPatch {
  readonly enabled?: boolean;
  readonly timeOfDay?: string;
}

export interface ReminderUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly catalog: ReminderCatalog;
  readonly clock: ReminderClock;
  /** Reads outside a transaction. */
  readonly reminders: ReminderRepository;
  readonly uow: UnitOfWork<ReminderScope>;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
}

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

function sessionUserId(ctx: Caller): string {
  const { userId } = ctx.actor;
  if (userId === null) throw new UnauthenticatedError();
  return userId;
}

function reminderTarget(app: string, key: string): AuditTarget {
  return { kind: REMINDER_TARGET_KIND, id: `${app}/${key}` };
}

function view(declared: DeclaredReminder, stored: ReminderSetting | undefined): ReminderView {
  return {
    ...declared,
    enabled: stored?.enabled ?? false,
    timeOfDay: stored?.timeOfDay ?? declared.defaultTimeOfDay,
    nextFireAt: stored?.nextFireAt ?? null,
  };
}

export function createReminderUseCases(deps: ReminderUseCaseDeps) {
  const { appAccess, catalog, clock, reminders } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };

  function nextFire(timeOfDay: string, timeZone: string): Date | null {
    return clock.nextFire(timeOfDay, timeZone, deps.now());
  }

  async function declaredAndAccessible(ctx: CallContext): Promise<readonly DeclaredReminder[]> {
    const access = await appAccess.forCaller(ctx);
    return catalog.declaredFor([...access.accessible]);
  }

  async function findDeclared(
    ctx: CallContext,
    app: string,
    key: string,
  ): Promise<DeclaredReminder> {
    const declared = (await declaredAndAccessible(ctx)).find((d) => d.app === app && d.key === key);
    if (declared === undefined) throw new NotFoundError();
    return declared;
  }

  async function list(ctx: CallContext): Promise<readonly ReminderView[]> {
    const userId = sessionUserId(ctx);
    const declared = await declaredAndAccessible(ctx);
    const stored = await reminders.listForMember(ctx.workspaceId, userId);
    return declared.map((d) =>
      view(
        d,
        stored.find((s) => s.app === d.app && s.key === d.key),
      ),
    );
  }

  async function timeZone(ctx: Caller): Promise<string> {
    return (await reminders.timeZoneOf(sessionUserId(ctx))) ?? DEFAULT_TIME_ZONE;
  }

  async function update(
    ctx: CallContext,
    app: string,
    key: string,
    patch: ReminderPatch,
  ): Promise<ReminderView> {
    const userId = sessionUserId(ctx);
    const declared = await findDeclared(ctx, app, key);
    if (patch.timeOfDay !== undefined && !TIME_OF_DAY_PATTERN.test(patch.timeOfDay)) {
      throw invalid("timeOfDay", "Use 24-hour HH:MM, for example 09:30.");
    }
    const zone = await timeZone(ctx);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: REMINDER_AUDIT_ACTIONS.updated,
      app: PLATFORM_APP,
      target: reminderTarget(app, key),
      async run(scope) {
        const id = { workspaceId: ctx.workspaceId, userId, app, key };
        const current = await scope.reminders.find(id);
        const before = view(declared, current ?? undefined);
        const enabled = patch.enabled ?? before.enabled;
        const timeOfDay = patch.timeOfDay ?? before.timeOfDay;
        if (enabled === before.enabled && timeOfDay === before.timeOfDay) return unchanged(before);
        const next: ReminderSetting = {
          ...id,
          enabled,
          timeOfDay,
          nextFireAt: enabled ? nextFire(timeOfDay, zone) : null,
        };
        await scope.reminders.save(next);
        return changed(view(declared, next), {
          summary: {
            before: { enabled: before.enabled, timeOfDay: before.timeOfDay },
            after: { enabled, timeOfDay },
          },
        });
      },
    });
  }

  /** The app calls this when the member did the thing today; the host skips that day's fire. */
  async function satisfy(ctx: CallContext, app: string, key: string): Promise<void> {
    const userId = sessionUserId(ctx);
    await findDeclared(ctx, app, key);
    const zone = await timeZone(ctx);
    const localDate = clock.localDate(deps.now(), zone);
    const call: WorkspaceCall = ctx;
    await runAudited(auditDeps, call, {
      action: REMINDER_AUDIT_ACTIONS.satisfied,
      app: PLATFORM_APP,
      target: reminderTarget(app, key),
      async run(scope) {
        const id = { workspaceId: ctx.workspaceId, userId, app, key };
        if (await scope.reminders.isSatisfied(id, localDate)) return unchanged(undefined);
        await scope.reminders.markSatisfied(id, localDate);
        return changed(undefined, { summary: { localDate } });
      },
    });
  }

  async function setTimeZone(ctx: Caller, requested: string): Promise<void> {
    const userId = sessionUserId(ctx);
    if (!clock.validTimeZone(requested)) throw invalid("timeZone", "This is not a time zone name.");
    const call: AuditedCall = { ...ctx, workspaceId: null };
    await runAudited(auditDeps, call, {
      action: REMINDER_AUDIT_ACTIONS.timeZoneChanged,
      app: PLATFORM_APP,
      target: { kind: MEMBER_TARGET_KIND, id: userId },
      async run(scope) {
        const previous = (await scope.reminders.timeZoneOf(userId)) ?? DEFAULT_TIME_ZONE;
        if (previous === requested) return unchanged(undefined);
        await scope.reminders.setTimeZone(userId, requested);
        for (const setting of await scope.reminders.listForUser(userId)) {
          if (!setting.enabled) continue;
          await scope.reminders.save({
            ...setting,
            nextFireAt: nextFire(setting.timeOfDay, requested),
          });
        }
        return changed(undefined, {
          summary: { before: { timeZone: previous }, after: { timeZone: requested } },
        });
      },
    });
  }

  return { list, update, satisfy, setTimeZone, timeZone };
}

export type ReminderUseCases = ReturnType<typeof createReminderUseCases>;
