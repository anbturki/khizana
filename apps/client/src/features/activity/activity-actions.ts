/**
 * The audit action codes the api writes (apps/backend/src/modules/audit/core/audit-actions.ts),
 * each to the message key of its plain-words verb under `activity.actions`. A code missing here
 * shows as the raw code, so a new action never breaks the feed.
 */
export const ACTION_MESSAGE_KEYS = {
  "page.created": "pageCreated",
  "page.updated": "pageUpdated",
  "page.moved": "pageMoved",
  "page.reordered": "pageReordered",
  "page.archived": "pageArchived",
  "page.restored": "pageRestored",
  "page.version_restored": "pageVersionRestored",
  "space.created": "spaceCreated",
  "space.updated": "spaceUpdated",
  "space.deleted": "spaceDeleted",
  "space.pinned": "spacePinned",
  "space.unpinned": "spaceUnpinned",
  "space.pins_reordered": "spacePinsReordered",
  "miniapp.installed": "appInstalled",
  "miniapp.enabled": "appEnabled",
  "miniapp.disabled": "appDisabled",
  "miniapp.uninstalled": "appUninstalled",
  "miniapp.purge_scheduled": "appPurgeScheduled",
  "miniapp.purge_cancelled": "appPurgeCancelled",
  "miniapp.purged": "appPurged",
  "miniapp.configured": "appConfigured",
  "miniapp.shown": "appShown",
  "miniapp.hidden": "appHidden",
  "miniapp.permissions_granted": "appPermissionsGranted",
  "miniapp.permissions_revoked": "appPermissionsRevoked",
  "link.created": "linkCreated",
  "link.deleted": "linkDeleted",
  "link.mentions_synced": "linkMentionsSynced",
  "link.target_tombstoned": "linkTargetTombstoned",
  "workspace.created": "workspaceCreated",
  "member.invited": "memberInvited",
  "member.role_changed": "memberRoleChanged",
  "member.removed": "memberRemoved",
  "member.left": "memberLeft",
  "member.time_zone_changed": "memberTimeZoneChanged",
  "telegram.link_code_issued": "telegramCodeIssued",
  "telegram.linked": "telegramLinked",
  "telegram.unlinked": "telegramUnlinked",
  "push.subscribed": "pushSubscribed",
  "push.subscriptions_listed": "pushSubscriptionsListed",
  "push.subscription_revoked": "pushSubscriptionRevoked",
  "reminder.updated": "reminderUpdated",
  "reminder.satisfied": "reminderSatisfied",
  "review.recorded": "reviewRecorded",
  "review.forgotten": "reviewForgotten",
  "review.reset": "reviewReset",
  "records.written": "recordsWritten",
  "records.deleted": "recordsDeleted",
  "ai.judged": "aiJudged",
  "data.exported": "dataExported",
  "data.imported": "dataImported",
  "mcp.token.created": "connectionCreated",
  "mcp.token.revoked": "connectionRevoked",
  "mcp.tool.called": "toolCalled",
  "file.uploaded": "fileUploaded",
  "file.saved": "fileSaved",
  "file.attached": "fileAttached",
  "file.deleted": "fileDeleted",
  "notification.setting_changed": "notificationSettingChanged",
  "notification.unsubscribed": "notificationUnsubscribed",
  "home.widgets_added": "homeWidgetsAdded",
  "home.widget_arranged": "homeWidgetArranged",
  "home.widget_removed": "homeWidgetRemoved",
  "home.reset": "homeReset",
  "home.initialized": "homeInitialized",
  "job_run.succeeded": "jobSucceeded",
  "job_run.failed": "jobFailed",
  "job_run.skipped": "jobSkipped",
  "schedule.created": "scheduleCreated",
  "schedule.replaced": "scheduleReplaced",
  "schedule.cancelled": "scheduleCancelled",
} as const satisfies Record<string, string>;

export type KnownAction = keyof typeof ACTION_MESSAGE_KEYS;
export type ActionMessageKey = (typeof ACTION_MESSAGE_KEYS)[KnownAction];

function isKnownAction(action: string): action is KnownAction {
  return Object.hasOwn(ACTION_MESSAGE_KEYS, action);
}

/** The verb's message key for a known code; null for a code this client has no words for. */
export function actionMessageKey(action: string): ActionMessageKey | null {
  if (!isKnownAction(action)) return null;
  return ACTION_MESSAGE_KEYS[action];
}
