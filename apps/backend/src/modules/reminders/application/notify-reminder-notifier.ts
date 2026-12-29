import type { NotifyInput } from "@khizana/host-sdk";
import { NOTIFICATION_CATEGORIES, NOTIFY_RECIPIENT_KIND } from "@khizana/shared/host";

const [, REMINDER_CATEGORY] = NOTIFICATION_CATEGORIES;

import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { ReminderNotifier } from "./fire-due-reminders";
import type { ReminderCatalog } from "./reminder-catalog";
import type { ReminderSetting } from "./reminder-store";

const REMINDER_ACTOR_KIND = "job";
const REMINDER_SOURCE = "job";

export type SendNotification = (
  ctx: CallContext,
  appId: string,
  input: NotifyInput,
) => Promise<{ readonly notified: number }>;

export interface NotifyReminderNotifierDeps {
  readonly send: SendNotification;
  readonly catalog: ReminderCatalog;
  readonly requestId: () => string;
  readonly now: () => Date;
}

const DAY_PART_LENGTH = 10;

/**
 * Sends the reminder to the member who owns it, as that member, through the app's own notify
 * channel settings. The key makes a repeat on the same day a no-op in the member's inbox.
 */
export function createNotifyReminderNotifier(deps: NotifyReminderNotifierDeps): ReminderNotifier {
  return {
    async notify(setting: ReminderSetting) {
      const declared = (await deps.catalog.declaredFor([setting.app])).find(
        (reminder) => reminder.key === setting.key,
      );
      if (declared === undefined) return;
      const ctx: CallContext = {
        actor: {
          kind: REMINDER_ACTOR_KIND,
          id: `reminders:${setting.app}:${setting.key}`,
          userId: setting.userId,
          label: declared.label,
        },
        workspaceId: setting.workspaceId,
        requestId: deps.requestId(),
        source: REMINDER_SOURCE,
        miniAppScope: MINI_APP_SCOPE_ALL,
      };
      const day = deps.now().toISOString().slice(0, DAY_PART_LENGTH);
      await deps.send(ctx, setting.app, {
        to: { kind: NOTIFY_RECIPIENT_KIND.users, userIds: [setting.userId] },
        title: declared.label,
        body: `Time for: ${declared.label}`,
        key: `reminder:${setting.key}:${day}`,
        category: REMINDER_CATEGORY,
      });
    },
  };
}
