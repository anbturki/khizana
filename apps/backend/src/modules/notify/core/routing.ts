import {
  ALL_CATEGORIES_SCOPE,
  type EffectiveStatus,
  NOTIFICATION_SETTING_SCOPES,
  NOTIFY_CHANNEL_DEFAULTS,
  NOTIFY_CHANNELS,
  type NotificationCategory,
  type NotificationSettingScope,
  type NotifyChannel,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { canAccess } from "../../mini-apps/core/access";
import { MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { StoredSetting } from "./notification-store";
import type { NotifyingApp } from "./recipient-directory";
import type { ChannelSetting } from "./use-case-types";

const INSTALLED = "installed" satisfies EffectiveStatus;

interface Choice {
  readonly category: NotificationSettingScope;
  readonly channel: NotifyChannel;
  readonly enabled: boolean;
}

/** The category's own choice, else the choice for every category of the app, else the channel's default. */
function choiceFor(
  stored: readonly Choice[],
  scope: NotificationSettingScope,
  channel: NotifyChannel,
): boolean {
  const own = stored.find((c) => c.category === scope && c.channel === channel);
  if (own !== undefined) return own.enabled;
  const everything = stored.find(
    (c) => c.category === ALL_CATEGORIES_SCOPE && c.channel === channel,
  );
  return everything?.enabled ?? NOTIFY_CHANNEL_DEFAULTS[channel];
}

/** The one place that decides which channels a member gets; quiet hours would go here. */
export function channelsFor(
  stored: readonly StoredSetting[],
  category: NotificationCategory,
): ReadonlySet<NotifyChannel> {
  return new Set(NOTIFY_CHANNELS.filter((channel) => choiceFor(stored, category, channel)));
}

export function channelsByUser(
  userIds: readonly string[],
  stored: readonly StoredSetting[],
  category: NotificationCategory,
): ReadonlyMap<string, ReadonlySet<NotifyChannel>> {
  const byUser = new Map<string, ReadonlySet<NotifyChannel>>();
  for (const userId of userIds) {
    const own = stored.filter((setting) => setting.userId === userId);
    byUser.set(userId, channelsFor(own, category));
  }
  return byUser;
}

/** The effective choice for one app, category scope and channel. */
export function effectiveChoice(
  stored: readonly ChannelSetting[],
  setting: Pick<ChannelSetting, "app" | "category" | "channel">,
): boolean {
  const ofApp = stored.filter((choice) => choice.app === setting.app);
  return choiceFor(ofApp, setting.category, setting.channel);
}

/** One entry per app, category scope and channel. */
export function settingsView(
  apps: readonly string[],
  stored: readonly ChannelSetting[],
): readonly ChannelSetting[] {
  return [...apps].sort().flatMap((app) =>
    NOTIFICATION_SETTING_SCOPES.flatMap((category) =>
      NOTIFY_CHANNELS.map((channel) => ({
        app,
        category,
        channel,
        enabled: effectiveChoice(stored, { app, category, channel }),
      })),
    ),
  );
}

/** Whether a member in this role may open the app, so may be told about it. */
export function reaches(appId: string, app: NotifyingApp, role: WorkspaceRole): boolean {
  return canAccess({
    status: INSTALLED,
    audience: app.audience,
    role,
    app: appId,
    scope: MINI_APP_SCOPE_ALL,
  });
}
