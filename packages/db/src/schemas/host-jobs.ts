import { primaryId, timestamps } from "@anbase/db";
import type { JsonValue } from "@anbase/errors";
import {
  ACTOR_KINDS,
  FINISHED_RUN_STATUSES,
  JOB_RUN_HANDLERS,
  JOB_RUN_STATUSES,
  JOB_RUN_TRIGGERS,
  MINI_APP_AUDIENCES,
  type MiniAppAudience,
  PLATFORM_APP,
  PLATFORM_JOBS,
  SCHEDULE_KINDS,
  SCHEDULE_STATUSES,
  type ScheduleKind,
  type ScheduleStatus,
} from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { allOrNone, inList, instantColumn, workspaceFkColumn } from "./host-columns";

const ACTIVE = ["active"] as const satisfies readonly ScheduleStatus[];
const RECURRING = ["recurring"] as const satisfies readonly ScheduleKind[];
const PLATFORM = [PLATFORM_APP] as const;
// Rows written before the column existed get the narrowest audience, so no subscriber wider than
// owners-only ever receives them.
const NARROWEST_AUDIENCE = "owners_only" satisfies MiniAppAudience;

export const schedule = pgTable(
  "schedule",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    job: text("job").notNull(),
    key: text("key").notNull(),
    kind: text("kind", { enum: SCHEDULE_KINDS }).notNull(),
    nextRunAt: instantColumn("next_run_at").notNull(),
    cron: text("cron"),
    input: jsonb("input").$type<JsonValue>().notNull(),
    runAsUserId: text("run_as_user_id").notNull(),
    status: text("status", { enum: SCHEDULE_STATUSES }).notNull(),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("schedule_active_key_uq")
      .on(t.workspaceId, t.app, t.key)
      .where(inList(t.status, ACTIVE)),
    index("schedule_ws_active_idx")
      .on(t.workspaceId, t.nextRunAt, t.id)
      .where(inList(t.status, ACTIVE)),
    index("schedule_due_idx").on(t.nextRunAt).where(inList(t.status, ACTIVE)),
    check("schedule_kind_ck", inList(t.kind, SCHEDULE_KINDS)),
    check("schedule_status_ck", inList(t.status, SCHEDULE_STATUSES)),
    check("schedule_cron_ck", sql`(${inList(t.kind, RECURRING)}) = (${t.cron} is not null)`),
  ],
);

export const jobRun = pgTable(
  "job_run",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    handlerKind: text("handler_kind", { enum: JOB_RUN_HANDLERS }).notNull(),
    handler: text("handler").notNull(),
    triggerKind: text("trigger_kind", { enum: JOB_RUN_TRIGGERS }).notNull(),
    triggerId: text("trigger_id").notNull(),
    dueAt: instantColumn("due_at").notNull(),
    input: jsonb("input").$type<JsonValue>().notNull(),
    runAsUserId: text("run_as_user_id"),
    status: text("status", { enum: JOB_RUN_STATUSES }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    recoveries: integer("recoveries").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    dispatchedAt: instantColumn("dispatched_at"),
    finishedAt: instantColumn("finished_at"),
    ...timestamps,
  },
  (t) => [
    unique("job_run_trigger_uq").on(t.workspaceId, t.triggerKind, t.triggerId, t.app, t.dueAt),
    index("job_run_status_idx").on(t.status, t.updatedAt),
    index("job_run_ws_recent_idx").on(t.workspaceId, t.createdAt, t.id),
    index("job_run_created_idx").on(t.createdAt),
    check("job_run_handler_kind_ck", inList(t.handlerKind, JOB_RUN_HANDLERS)),
    check("job_run_trigger_kind_ck", inList(t.triggerKind, JOB_RUN_TRIGGERS)),
    check("job_run_status_ck", inList(t.status, JOB_RUN_STATUSES)),
    check("job_run_attempts_ck", sql`${t.attempts} >= 0`),
    check("job_run_recoveries_ck", sql`${t.recoveries} >= 0`),
    check(
      "job_run_platform_app_ck",
      sql`(${inList(t.handlerKind, PLATFORM)}) = (${inList(t.app, PLATFORM)})`,
    ),
    check(
      "job_run_platform_handler_ck",
      sql`not (${inList(t.handlerKind, PLATFORM)}) or ${inList(t.handler, PLATFORM_JOBS)}`,
    ),
    check(
      "job_run_run_as_ck",
      sql`(${inList(t.handlerKind, PLATFORM)}) = (${t.runAsUserId} is null)`,
    ),
    check(
      "job_run_finished_ck",
      sql`(${inList(t.status, FINISHED_RUN_STATUSES)}) = (${t.finishedAt} is not null)`,
    ),
  ],
);

export const event = pgTable(
  "event",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    name: text("name").notNull(),
    subjectApp: text("subject_app"),
    subjectKind: text("subject_kind"),
    subjectId: text("subject_id"),
    data: jsonb("data").$type<{ readonly [key: string]: JsonValue }>().notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id").notNull(),
    actorUserId: text("actor_user_id"),
    requestId: text("request_id").notNull(),
    publisherAudience: text("publisher_audience", { enum: MINI_APP_AUDIENCES })
      .notNull()
      .default(NARROWEST_AUDIENCE),
    hops: integer("hops").notNull().default(0),
    occurredAt: instantColumn("occurred_at").notNull().defaultNow(),
  },
  (t) => [
    index("event_ws_name_idx").on(t.workspaceId, t.name, t.occurredAt),
    index("event_occurred_idx").on(t.occurredAt),
    check("event_actor_kind_ck", inList(t.actorKind, ACTOR_KINDS)),
    check("event_subject_ck", allOrNone(t.subjectApp, t.subjectKind, t.subjectId)),
    check("event_data_object_ck", sql`jsonb_typeof(${t.data}) = 'object'`),
    check("event_publisher_audience_ck", inList(t.publisherAudience, MINI_APP_AUDIENCES)),
    check("event_hops_ck", sql`${t.hops} >= 0`),
  ],
);
