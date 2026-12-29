export const WORKSPACE_ROLES = ["owner", "editor", "viewer"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export const ROLE_RANK = { owner: 3, editor: 2, viewer: 1 } as const satisfies Record<
  WorkspaceRole,
  number
>;

export const ACTOR_KINDS = ["user", "system", "mcp_client", "telegram", "job"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const AGENT_CLIENT_KINDS = ["claude", "claude-code", "codex", "chatgpt", "other"] as const;
export type AgentClientKind = (typeof AGENT_CLIENT_KINDS)[number];

export const MCP_CONNECTION_KINDS = ["api_key"] as const;
export type McpConnectionKind = (typeof MCP_CONNECTION_KINDS)[number];

export const AUDIT_SOURCES = ["web", "mcp", "telegram", "api", "job", "email"] as const;
export type AuditSource = (typeof AUDIT_SOURCES)[number];
export const AUDIT_RESULTS = ["success", "failure"] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];
export const RESERVED_WORKSPACE_SLUGS = [
  "api",
  "auth",
  "files",
  "icons",
  "manifest.webmanifest",
  "mcp",
  "notifications",
  "offline",
  "sign-in",
  "sw.js",
  "telegram",
] as const;
export type ReservedWorkspaceSlug = (typeof RESERVED_WORKSPACE_SLUGS)[number];
export function isReservedWorkspaceSlug(slug: string): slug is ReservedWorkspaceSlug {
  return (RESERVED_WORKSPACE_SLUGS as readonly string[]).includes(slug.toLowerCase());
}

// Every user's own workspace is created with this slug prefix and their user id.
export const PERSONAL_WORKSPACE_SLUG_PREFIX = "personal-";

export const PLATFORM_APP = "platform";
export const RESERVED_APP_IDS = [PLATFORM_APP, "host", "apps"] as const;

export const HOST_PERMISSIONS = [
  "search.write",
  "references.read",
  "references.write",
  "files.read",
  "files.write",
  "notify.send",
  "scheduler.write",
  "events.publish",
  "reminders.write",
  "review.write",
  "ai.judge",
  "records.write",
  "spaces.write",
  "email.receive",
  "email.send",
] as const;
export type HostPermission = (typeof HOST_PERMISSIONS)[number];

export const OPERATION_ACCESS = ["read", "write"] as const;
export type OperationAccess = (typeof OPERATION_ACCESS)[number];
export const ACCESS_MIN_ROLE = { read: "viewer", write: "editor" } as const satisfies Record<
  OperationAccess,
  WorkspaceRole
>;
export const HTTP_METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export const INSTALLATION_STATUSES = [
  "installed",
  "disabled",
  "uninstalled",
  "purge_pending",
  "purged",
] as const;
export type InstallationStatus = (typeof INSTALLATION_STATUSES)[number];
// The app is gone from the workspace; its row stays so a reinstall reuses it.
export const REMOVED_INSTALLATION_STATUSES = [
  "uninstalled",
  "purge_pending",
  "purged",
] as const satisfies readonly InstallationStatus[];
export type RemovedInstallationStatus = (typeof REMOVED_INSTALLATION_STATUSES)[number];
export function isRemovedStatus(status: string): status is RemovedInstallationStatus {
  return REMOVED_INSTALLATION_STATUSES.some((removed) => removed === status);
}
// An owner can cancel a purge until this many days after asking for it.
export const MINI_APP_PURGE_GRACE_DAYS = 7;
// Derived at read time from the grant and the manifest; never stored.
export const NEEDS_CONSENT = "needs_consent";
export const EFFECTIVE_STATUSES = [...INSTALLATION_STATUSES, NEEDS_CONSENT] as const;
export type EffectiveStatus = (typeof EFFECTIVE_STATUSES)[number];
export const MINI_APP_AUDIENCES = ["all_members", "owners_only"] as const;
export type MiniAppAudience = (typeof MINI_APP_AUDIENCES)[number];
export const ACTIVATION_POLICIES = ["opt_in", "default_on", "required"] as const;
export type ActivationPolicy = (typeof ACTIVATION_POLICIES)[number];
export const MEMBER_CHOICES = ["shown", "hidden"] as const;
export type MemberChoice = (typeof MEMBER_CHOICES)[number];
export const MINI_APP_SENSITIVITIES = ["normal", "high"] as const;
export type MiniAppSensitivity = (typeof MINI_APP_SENSITIVITIES)[number];
// Host-owned tones, not colors: the host maps each to theme tokens so contrast and dark mode stay its call.
export const MINI_APP_ACCENTS = ["teal", "indigo", "amber", "olive", "rose", "slate"] as const;
export type MiniAppAccent = (typeof MINI_APP_ACCENTS)[number];
export const DEFAULT_MINI_APP_ACCENT: MiniAppAccent = "teal";
export function isMiniAppAccent(value: unknown): value is MiniAppAccent {
  return MINI_APP_ACCENTS.some((accent) => accent === value);
}

export const SEARCH_LANGUAGES = ["simple", "english", "arabic"] as const;
export type SearchLanguage = (typeof SEARCH_LANGUAGES)[number];

export const FILE_STATUSES = ["pending", "staged", "attached", "deleted"] as const;
export type FileStatus = (typeof FILE_STATUSES)[number];
// Every other type is served as a download. SVG can carry script, so it is never inline.
export const INLINE_FILE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
] as const;
export type InlineFileType = (typeof INLINE_FILE_TYPES)[number];

export const OUTBOUND_CHANNELS = ["email", "telegram", "push"] as const;
export type OutboundChannel = (typeof OUTBOUND_CHANNELS)[number];
export const IN_APP_CHANNEL = "in_app";
export const NOTIFY_CHANNELS = [IN_APP_CHANNEL, ...OUTBOUND_CHANNELS] as const;
// What a notification is about; a member can switch each one off per app and channel.
export const NOTIFICATION_CATEGORIES = ["general", "reminder", "agent_activity"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export const DEFAULT_NOTIFICATION_CATEGORY = "general" satisfies NotificationCategory;
export const ALL_CATEGORIES_SCOPE = "all";
// A setting covers one category, or every category of the app when its scope is "all".
export const NOTIFICATION_SETTING_SCOPES = [
  ALL_CATEGORIES_SCOPE,
  ...NOTIFICATION_CATEGORIES,
] as const;
export type NotificationSettingScope = (typeof NOTIFICATION_SETTING_SCOPES)[number];
export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];
// A member with no stored setting for an app and channel gets this. Telegram and push start off:
// a send queues one delivery run per member and channel, and most members have no linked chat or
// subscribed device.
export const NOTIFY_CHANNEL_DEFAULTS = {
  in_app: true,
  email: true,
  telegram: false,
  push: false,
} as const satisfies Record<NotifyChannel, boolean>;
export const NOTIFY_RECIPIENT_KIND = { users: "users", members: "members" } as const;
export type NotifyRecipientKind =
  (typeof NOTIFY_RECIPIENT_KIND)[keyof typeof NOTIFY_RECIPIENT_KIND];
export const SEND_OUTCOMES = ["sent", "no_address", "rejected"] as const;
export type SendOutcome = (typeof SEND_OUTCOMES)[number];
export const PUSH_TRANSPORT_KINDS = ["webcrypto_web_push"] as const;
export type PushTransportKind = (typeof PUSH_TRANSPORT_KINDS)[number];
// The Web Push services the browsers use; an entry starting with a dot matches any host under it.
export const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
] as const;
const HTTPS_PROTOCOL = "https:";
const HTTPS_PORT = "443";
const SUFFIX_MARK = ".";

function matchesPushHost(host: string, entry: string): boolean {
  if (entry.startsWith(SUFFIX_MARK)) return host.endsWith(entry);
  return host === entry;
}

/** Only an https URL on a known push service, with no credentials and the default port. */
export function isPushServiceEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== HTTPS_PROTOCOL) return false;
  if (url.username !== "" || url.password !== "") return false;
  if (url.port !== "" && url.port !== HTTPS_PORT) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return PUSH_SERVICE_HOSTS.some((entry) => matchesPushHost(host, entry));
}
export const PUSH_SUBSCRIPTION_LIMITS = {
  endpointChars: 2_048,
  userAgentChars: 512,
  perMember: 20,
} as const;

export const SCHEDULE_KINDS = ["once", "recurring"] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];
export const SCHEDULE_STATUSES = ["active", "done", "cancelled"] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];
export const RECURRENCE_TARGETS = ["installation"] as const;
export type RecurrenceTarget = (typeof RECURRENCE_TARGETS)[number];

export const JOB_RUN_STATUSES = [
  "pending",
  "dispatched",
  "running",
  "succeeded",
  "failed",
  "skipped",
] as const;
export type JobRunStatus = (typeof JOB_RUN_STATUSES)[number];
export const FINISHED_RUN_STATUSES = [
  "succeeded",
  "failed",
  "skipped",
] as const satisfies readonly JobRunStatus[];
export type FinishedRunStatus = (typeof FINISHED_RUN_STATUSES)[number];
export const APP_RUN_HANDLERS = ["app_job", "app_subscriber"] as const;
export type AppRunHandler = (typeof APP_RUN_HANDLERS)[number];
export const JOB_RUN_HANDLERS = [...APP_RUN_HANDLERS, PLATFORM_APP] as const;
export type JobRunHandler = (typeof JOB_RUN_HANDLERS)[number];
export const JOB_RUN_TRIGGERS = ["schedule", "event", "host"] as const;
export type JobRunTrigger = (typeof JOB_RUN_TRIGGERS)[number];
export const PLATFORM_JOBS = ["notify.deliver", "files.purge", "backup.run"] as const;
export type PlatformJob = (typeof PLATFORM_JOBS)[number];
export const HOST_DURABLE_JOBS = { run: "host.run", tick: "host.tick" } as const;
export type HostDurableJob = (typeof HOST_DURABLE_JOBS)[keyof typeof HOST_DURABLE_JOBS];
export const HOST_TICK_CRON = "* * * * *";

export const HOST_ENV_KEYS = {
  miniApps: "HOST_MINI_APPS",
  pageCursorKey: "PAGE_CURSOR_KEY",
  auditCursorKey: "AUDIT_CURSOR_KEY",
  webAppUrl: "WEB_APP_URL",
  notifyUnsubscribeKey: "NOTIFY_UNSUBSCRIBE_KEY",
  telegramBotToken: "TELEGRAM_BOT_TOKEN",
  telegramWebhookSecret: "TELEGRAM_WEBHOOK_SECRET",
  anthropicApiKey: "ANTHROPIC_API_KEY",
  aiJudgeModel: "AI_JUDGE_ANTHROPIC_MODEL",
  aiJudgeDailySpendCapMicroUsd: "AI_JUDGE_DAILY_SPEND_CAP_MICRO_USD",
  aiJudgeGlobalDailySpendCapMicroUsd: "AI_JUDGE_GLOBAL_DAILY_SPEND_CAP_MICRO_USD",
  emailDomains: "EMAIL_DOMAINS",
  emailFromAddress: "EMAIL_FROM_ADDRESS",
  emailAppDailyBudget: "EMAIL_APP_DAILY_BUDGET",
  mailProvisionerKind: "MAIL_PROVISIONER_KIND",
  cloudflareMailApiToken: "CLOUDFLARE_MAIL_API_TOKEN",
  cloudflareMailZoneId: "CLOUDFLARE_MAIL_ZONE_ID",
  mailInboundWorkerName: "MAIL_INBOUND_WORKER_NAME",
  mailReservedDomains: "MAIL_RESERVED_DOMAINS",
  vapidPublicKey: "VAPID_PUBLIC_KEY",
  vapidPrivateJwk: "VAPID_PRIVATE_JWK",
  vapidSubject: "VAPID_SUBJECT",
} as const;

export const MAIL_PROVISIONER_KINDS = ["cloudflare"] as const;
export type MailProvisionerKind = (typeof MAIL_PROVISIONER_KINDS)[number];

export const BACKUP_TARGET_KINDS = ["s3"] as const;
export type BackupTargetKind = (typeof BACKUP_TARGET_KINDS)[number];
export const BACKUP_SNAPSHOT_STATUSES = ["succeeded", "failed"] as const;
export type BackupSnapshotStatus = (typeof BACKUP_SNAPSHOT_STATUSES)[number];
/** The cron line is read in UTC. */
export const BACKUP_DEFAULTS = { cron: "0 3 * * *" } as const;

export const BACKUP_ENV_KEYS = {
  targets: "BACKUP_TARGETS",
  cron: "BACKUP_CRON",
  s3Bucket: "BACKUP_S3_BUCKET",
  s3Endpoint: "BACKUP_S3_ENDPOINT",
  s3Region: "BACKUP_S3_REGION",
  s3AccessKeyId: "BACKUP_S3_ACCESS_KEY_ID",
  s3SecretAccessKey: "BACKUP_S3_SECRET_ACCESS_KEY",
} as const;

export const AUTH_ENV_KEYS = {
  methods: "AUTH_METHODS",
  googleClientId: "GOOGLE_CLIENT_ID",
  googleClientSecret: "GOOGLE_CLIENT_SECRET",
} as const;
