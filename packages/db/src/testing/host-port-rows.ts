import type {
  ActorKind,
  AppRunHandler,
  FileStatus,
  JobRunStatus,
  JobRunTrigger,
  NotifyChannel,
  ScheduleKind,
  ScheduleStatus,
} from "@khizana/shared/host";
import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import {
  appRecord,
  event,
  file,
  fileUsage,
  importRun,
  jobRun,
  notification,
  notificationSetting,
  pushSubscription,
  reminderSatisfaction,
  reminderSetting,
  reviewCard,
  reviewLog,
  schedule,
} from "../host";
import { insertUser } from "./database";
import { FIXTURE_ACTOR, FIXTURE_APP, FIXTURE_KIND, type Row } from "./fixtures";

export const HOST_PORT_TABLES = {
  file: getTableName(file),
  fileUsage: getTableName(fileUsage),
  notification: getTableName(notification),
  notificationSetting: getTableName(notificationSetting),
  pushSubscription: getTableName(pushSubscription),
  reminderSetting: getTableName(reminderSetting),
  reminderSatisfaction: getTableName(reminderSatisfaction),
  importRun: getTableName(importRun),
  appRecord: getTableName(appRecord),
  reviewCard: getTableName(reviewCard),
  reviewLog: getTableName(reviewLog),
  schedule: getTableName(schedule),
  jobRun: getTableName(jobRun),
  event: getTableName(event),
} as const;

export const FIXTURE_SHA256 = "0".repeat(64);
export const FIXTURE_JOB = "probe";

export async function insertFile(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const row: Row = {
    id,
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    status: "staged" satisfies FileStatus,
    name: "probe.png",
    mime_type: "image/png",
    byte_size: 3,
    sha256: FIXTURE_SHA256,
    storage_key: `ws/${workspaceId}/${FIXTURE_APP}/${id}`,
    uploaded_by: FIXTURE_ACTOR,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.file)} ${tx(row)}`;
  return id;
}

export async function insertFileUsage(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = { workspace_id: workspaceId, ...overrides };
  await tx`insert into ${tx(HOST_PORT_TABLES.fileUsage)} ${tx(row)}`;
}

export async function insertNotification(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    recipient_user_id: await insertUser(tx),
    app: FIXTURE_APP,
    title: "Probe",
    body: "probe body",
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.notification)} ${tx(row)}`;
}

export async function insertNotificationSetting(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    app: FIXTURE_APP,
    channel: "email" satisfies NotifyChannel,
    enabled: false,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.notificationSetting)} ${tx(row)}`;
}

export async function insertPushSubscription(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`,
    p256dh: "probe-p256dh",
    auth: "probe-auth",
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.pushSubscription)} ${tx(row)}`;
}

export async function insertReminderSetting(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    app: FIXTURE_APP,
    key: "daily",
    enabled: true,
    time_of_day: "09:00",
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.reminderSetting)} ${tx(row)}`;
}

export async function insertReminderSatisfaction(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    app: FIXTURE_APP,
    key: "daily",
    local_date: "2026-11-08",
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.reminderSatisfaction)} ${tx(row)}`;
}

export async function insertImportRun(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    importer: "items",
    content_sha256: "a".repeat(64),
    item_count: 1,
    result: tx.json({ created: 1, updated: 0, unchanged: 0 }),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.importRun)} ${tx(row)}`;
}

export async function insertAppRecord(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    collection: "probe",
    scope: "workspace",
    owner_id: "",
    id: "item-1",
    data: tx.json({ probe: true }),
    version: 1,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.appRecord)} ${tx(row)}`;
}

export async function insertReviewCard(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const now = new Date();
  const row: Row = {
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    app: FIXTURE_APP,
    item_kind: FIXTURE_KIND,
    item_id: "item-1",
    algorithm: "fsrs",
    algorithm_version: "6.0.0",
    state: tx.json({ probe: true }),
    due_at: now,
    reps: 1,
    lapses: 0,
    last_grade: "good",
    last_reviewed_at: now,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.reviewCard)} ${tx(row)}`;
}

export async function insertReviewLog(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    id: crypto.randomUUID(),
    workspace_id: workspaceId,
    user_id: await insertUser(tx),
    app: FIXTURE_APP,
    item_kind: FIXTURE_KIND,
    item_id: "item-1",
    grade: "good",
    algorithm: "fsrs",
    algorithm_version: "6.0.0",
    log: tx.json({ probe: true }),
    reviewed_at: new Date(),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.reviewLog)} ${tx(row)}`;
}

export async function insertSchedule(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    job: FIXTURE_JOB,
    key: "probe-1",
    kind: "once" satisfies ScheduleKind,
    next_run_at: new Date(),
    input: tx.json({}),
    run_as_user_id: FIXTURE_ACTOR,
    status: "active" satisfies ScheduleStatus,
    created_by: FIXTURE_ACTOR,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.schedule)} ${tx(row)}`;
}

export async function insertJobRun(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    handler_kind: "app_job" satisfies AppRunHandler,
    handler: FIXTURE_JOB,
    trigger_kind: "schedule" satisfies JobRunTrigger,
    trigger_id: crypto.randomUUID(),
    due_at: new Date(),
    input: tx.json({}),
    run_as_user_id: FIXTURE_ACTOR,
    status: "pending" satisfies JobRunStatus,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.jobRun)} ${tx(row)}`;
}

export async function insertEvent(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    name: `${FIXTURE_APP}.probed`,
    subject_app: FIXTURE_APP,
    subject_kind: FIXTURE_KIND,
    subject_id: "granted-1",
    data: tx.json({ note: "probe" }),
    actor_kind: "user" satisfies ActorKind,
    actor_id: FIXTURE_ACTOR,
    actor_user_id: FIXTURE_ACTOR,
    request_id: crypto.randomUUID(),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PORT_TABLES.event)} ${tx(row)}`;
}
