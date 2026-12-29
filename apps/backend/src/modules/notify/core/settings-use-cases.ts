import { NotFoundError } from "@anbase/errors";
import {
  type ActorKind,
  type AuditSource,
  NOTIFICATION_SETTING_SCOPES,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { NOTIFICATION_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditTarget } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import type { UnsubscribeClaim } from "./notification-links";
import { effectiveChoice, settingsView } from "./routing";
import { callerUserId, type NotifyUseCaseDeps } from "./use-case-deps";
import type { ChannelSetting, UnsubscribeInput, UnsubscribePreview } from "./use-case-types";

const SETTING_TARGET_KIND = "notification_setting";
const UNSUBSCRIBE_SOURCE = "web" satisfies AuditSource;
const USER_ACTOR = "user" satisfies ActorKind;

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

function settingTarget(setting: Pick<ChannelSetting, "app" | "category" | "channel">): AuditTarget {
  return { kind: SETTING_TARGET_KIND, id: `${setting.app}/${setting.category}/${setting.channel}` };
}

/** Each member's own channel choices; a viewer may change their own. */
export function createSettingsUseCases(deps: NotifyUseCaseDeps) {
  const { appAccess, settings, recipients, tokens } = deps;
  const audited = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  async function listSettings(ctx: CallContext): Promise<readonly ChannelSetting[]> {
    const access = await appAccess.forCaller(ctx);
    const stored = await settings.listFor(ctx.workspaceId, callerUserId(ctx));
    return settingsView([...access.accessible], stored);
  }

  function store(call: WorkspaceCall, userId: string, setting: ChannelSetting, action: string) {
    return runAudited(audited, call, {
      action,
      app: PLATFORM_APP,
      target: settingTarget(setting),
      async run(scope) {
        const stored = await scope.settings.listFor(call.workspaceId, userId);
        const current = effectiveChoice(stored, setting);
        if (current === setting.enabled) return unchanged(setting);
        await scope.settings.set(call.workspaceId, userId, setting, deps.clock());
        return changed(setting, {
          summary: { app: setting.app, category: setting.category, enabled: setting.enabled },
        });
      },
    });
  }

  async function setSetting(ctx: CallContext, setting: ChannelSetting): Promise<ChannelSetting> {
    const access = await appAccess.forCaller(ctx);
    if (!access.accessible.has(setting.app)) throw new NotFoundError();
    return store(ctx, callerUserId(ctx), setting, NOTIFICATION_AUDIT_ACTIONS.settingChanged);
  }

  async function turnOff(claim: UnsubscribeClaim, requestId: string): Promise<void> {
    const { workspaceId, userId, app, channel } = claim;
    const [member] = await recipients.members(workspaceId, { userIds: [userId] });
    if (member === undefined) return;
    const call: WorkspaceCall = {
      workspaceId,
      actor: { kind: USER_ACTOR, id: userId, userId, label: member.name },
      source: UNSUBSCRIBE_SOURCE,
      requestId,
    };
    for (const category of NOTIFICATION_SETTING_SCOPES) {
      const off: ChannelSetting = { app, category, channel, enabled: false };
      await store(call, userId, off, NOTIFICATION_AUDIT_ACTIONS.unsubscribed);
    }
  }

  function readClaim(token: string): UnsubscribeClaim {
    const claim = tokens.read(token);
    if (claim === null) throw new NotFoundError();
    return claim;
  }

  /** The token is the only authority; a member who has since left is a quiet success. */
  async function unsubscribe(input: UnsubscribeInput): Promise<void> {
    await turnOff(readClaim(input.token), input.requestId);
  }

  async function previewUnsubscribe(token: string): Promise<UnsubscribePreview> {
    const { app, channel } = readClaim(token);
    return { app, channel };
  }

  return { listSettings, setSetting, unsubscribe, previewUnsubscribe };
}
