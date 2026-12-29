export const APP_RECORD_SCOPES = ["member", "workspace"] as const;
export type AppRecordScope = (typeof APP_RECORD_SCOPES)[number];
export const APP_RECORD_SCOPE = {
  member: "member",
  workspace: "workspace",
} as const satisfies Record<AppRecordScope, AppRecordScope>;

export const APP_RECORD_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

export const APP_RECORD_LIMITS = {
  maxBytes: 65_536,
  listDefaultPageSize: 50,
  listMaxPageSize: 200,
  maxPerApp: 10_000,
} as const;

export const APP_RECORD_ERROR_CODES = {
  versionConflict: "records.version_conflict",
  tooLarge: "records.too_large",
  quotaExceeded: "records.quota_exceeded",
} as const;
