import type { FinishedRunStatus } from "@khizana/shared/host";

export const MINI_APP_AUDIT_ACTIONS = {
  installed: "miniapp.installed",
  enabled: "miniapp.enabled",
  disabled: "miniapp.disabled",
  uninstalled: "miniapp.uninstalled",
  purgeScheduled: "miniapp.purge_scheduled",
  purgeCancelled: "miniapp.purge_cancelled",
  purged: "miniapp.purged",
  configured: "miniapp.configured",
  shown: "miniapp.shown",
  hidden: "miniapp.hidden",
  permissionsGranted: "miniapp.permissions_granted",
  permissionsRevoked: "miniapp.permissions_revoked",
} as const;
export type MiniAppAuditAction =
  (typeof MINI_APP_AUDIT_ACTIONS)[keyof typeof MINI_APP_AUDIT_ACTIONS];

export const LINK_AUDIT_ACTIONS = {
  created: "link.created",
  deleted: "link.deleted",
  mentionsSynced: "link.mentions_synced",
  targetTombstoned: "link.target_tombstoned",
} as const;
export type LinkAuditAction = (typeof LINK_AUDIT_ACTIONS)[keyof typeof LINK_AUDIT_ACTIONS];

export const WORKSPACE_AUDIT_ACTIONS = {
  created: "workspace.created",
} as const;
export type WorkspaceAuditAction =
  (typeof WORKSPACE_AUDIT_ACTIONS)[keyof typeof WORKSPACE_AUDIT_ACTIONS];

export const MEMBER_AUDIT_ACTIONS = {
  invited: "member.invited",
  roleChanged: "member.role_changed",
  removed: "member.removed",
  left: "member.left",
} as const;
export type MemberAuditAction = (typeof MEMBER_AUDIT_ACTIONS)[keyof typeof MEMBER_AUDIT_ACTIONS];

export const AUTH_AUDIT_TARGETS = { user: "user" } as const;

export const TELEGRAM_LINK_AUDIT_ACTIONS = {
  codeIssued: "telegram.link_code_issued",
  linked: "telegram.linked",
  unlinked: "telegram.unlinked",
} as const;
export type TelegramLinkAuditAction =
  (typeof TELEGRAM_LINK_AUDIT_ACTIONS)[keyof typeof TELEGRAM_LINK_AUDIT_ACTIONS];

export const REMINDER_AUDIT_ACTIONS = {
  updated: "reminder.updated",
  satisfied: "reminder.satisfied",
  timeZoneChanged: "member.time_zone_changed",
} as const;
export type ReminderAuditAction =
  (typeof REMINDER_AUDIT_ACTIONS)[keyof typeof REMINDER_AUDIT_ACTIONS];

export const REVIEW_AUDIT_ACTIONS = {
  recorded: "review.recorded",
  forgotten: "review.forgotten",
  reset: "review.reset",
} as const;
export type ReviewAuditAction = (typeof REVIEW_AUDIT_ACTIONS)[keyof typeof REVIEW_AUDIT_ACTIONS];

export const RECORD_AUDIT_ACTIONS = {
  written: "records.written",
  deleted: "records.deleted",
} as const;
export type RecordAuditAction = (typeof RECORD_AUDIT_ACTIONS)[keyof typeof RECORD_AUDIT_ACTIONS];

export const AI_JUDGE_AUDIT_ACTIONS = { judged: "ai.judged" } as const;
export type AiJudgeAuditAction =
  (typeof AI_JUDGE_AUDIT_ACTIONS)[keyof typeof AI_JUDGE_AUDIT_ACTIONS];

export const DATA_TRANSFER_AUDIT_ACTIONS = {
  exported: "data.exported",
  imported: "data.imported",
} as const;
export type DataTransferAuditAction =
  (typeof DATA_TRANSFER_AUDIT_ACTIONS)[keyof typeof DATA_TRANSFER_AUDIT_ACTIONS];

export const BACKUP_AUDIT_ACTIONS = {
  requested: "backup.requested",
  created: "backup.created",
} as const;
export type BackupAuditAction = (typeof BACKUP_AUDIT_ACTIONS)[keyof typeof BACKUP_AUDIT_ACTIONS];

export const MCP_AUDIT_ACTIONS = {
  tokenCreated: "mcp.token.created",
  tokenRevoked: "mcp.token.revoked",
  toolCalled: "mcp.tool.called",
} as const;
export type McpAuditAction = (typeof MCP_AUDIT_ACTIONS)[keyof typeof MCP_AUDIT_ACTIONS];

export const FILE_AUDIT_ACTIONS = {
  uploaded: "file.uploaded",
  saved: "file.saved",
  attached: "file.attached",
  deleted: "file.deleted",
} as const;
export type FileAuditAction = (typeof FILE_AUDIT_ACTIONS)[keyof typeof FILE_AUDIT_ACTIONS];

export const NOTIFICATION_AUDIT_ACTIONS = {
  settingChanged: "notification.setting_changed",
  unsubscribed: "notification.unsubscribed",
} as const;
export type NotificationAuditAction =
  (typeof NOTIFICATION_AUDIT_ACTIONS)[keyof typeof NOTIFICATION_AUDIT_ACTIONS];

export const PUSH_AUDIT_ACTIONS = {
  subscribed: "push.subscribed",
  listed: "push.subscriptions_listed",
  revoked: "push.subscription_revoked",
} as const;
export type PushAuditAction = (typeof PUSH_AUDIT_ACTIONS)[keyof typeof PUSH_AUDIT_ACTIONS];

export const PAGE_AUDIT_ACTIONS = {
  created: "page.created",
  updated: "page.updated",
  moved: "page.moved",
  reordered: "page.reordered",
  archived: "page.archived",
  restored: "page.restored",
  versionRestored: "page.version_restored",
} as const;
export type PageAuditAction = (typeof PAGE_AUDIT_ACTIONS)[keyof typeof PAGE_AUDIT_ACTIONS];

export const SPACE_AUDIT_ACTIONS = {
  created: "space.created",
  updated: "space.updated",
  deleted: "space.deleted",
  pinned: "space.pinned",
  unpinned: "space.unpinned",
  pinsReordered: "space.pins_reordered",
} as const;
export type SpaceAuditAction = (typeof SPACE_AUDIT_ACTIONS)[keyof typeof SPACE_AUDIT_ACTIONS];

export const HOME_AUDIT_ACTIONS = {
  widgetsAdded: "home.widgets_added",
  widgetArranged: "home.widget_arranged",
  widgetRemoved: "home.widget_removed",
  reset: "home.reset",
  initialized: "home.initialized",
} as const;
export type HomeAuditAction = (typeof HOME_AUDIT_ACTIONS)[keyof typeof HOME_AUDIT_ACTIONS];

export const JOB_RUN_AUDIT_ACTIONS = {
  succeeded: "job_run.succeeded",
  failed: "job_run.failed",
  skipped: "job_run.skipped",
} as const satisfies Record<FinishedRunStatus, string>;
export type JobRunAuditAction = (typeof JOB_RUN_AUDIT_ACTIONS)[keyof typeof JOB_RUN_AUDIT_ACTIONS];

export const SCHEDULE_AUDIT_ACTIONS = {
  created: "schedule.created",
  replaced: "schedule.replaced",
  cancelled: "schedule.cancelled",
} as const;
export type ScheduleAuditAction =
  (typeof SCHEDULE_AUDIT_ACTIONS)[keyof typeof SCHEDULE_AUDIT_ACTIONS];

export const EMAIL_AUDIT_ACTIONS = {
  domainClaimed: "email.domain_claimed",
  domainReleased: "email.domain_released",
  domainChecked: "email.domain_checked",
  domainProvisioned: "email.domain_provisioned",
  addressRouted: "email.address_routed",
  addressUnrouted: "email.address_unrouted",
  sent: "email.sent",
  sendFailed: "email.send_failed",
} as const;
export type EmailAuditAction = (typeof EMAIL_AUDIT_ACTIONS)[keyof typeof EMAIL_AUDIT_ACTIONS];
