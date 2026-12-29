import { afterAll, describe, expect, test } from "bun:test";
import {
  type FileStatus,
  type JobRunStatus,
  PLATFORM_APP,
  type PlatformJob,
  type ScheduleKind,
  type ScheduleStatus,
} from "@khizana/shared/host";
import type { TransactionSql } from "postgres";
import { constraintProbe } from "./testing/constraint-probe";
import { connectAsOwner, insertUser, SQL_STATES } from "./testing/database";
import { FIXTURE_APP, FIXTURE_KIND, type Row } from "./testing/fixtures";
import {
  HOST_PORT_TABLES,
  insertEvent,
  insertFile,
  insertFileUsage,
  insertJobRun,
  insertNotification,
  insertNotificationSetting,
  insertSchedule,
} from "./testing/host-port-rows";

const sql = connectAsOwner();
const { inTenant, expectViolation, expectTenantViolation } = constraintProbe(sql);

afterAll(async () => {
  await sql.end();
});

type Insert = (tx: TransactionSql, workspaceId: string, overrides?: Row) => Promise<unknown>;

type InvalidCase = readonly [label: string, overrides: Row, constraint: string];

function rejectsEach(insert: Insert, cases: readonly InvalidCase[]): void {
  test.each(cases)("rejects %s", async (_label, overrides, constraint) => {
    await expectTenantViolation(
      (tx, workspaceId) => insert(tx, workspaceId, overrides),
      SQL_STATES.checkViolation,
      constraint,
    );
  });
}

const OTHER_APP = "other";
const RECORD = { record_kind: FIXTURE_KIND, record_id: "granted-1" } as const;
const ATTACHED: FileStatus = "attached";
const PLATFORM_RUN = {
  app: PLATFORM_APP,
  handler_kind: PLATFORM_APP,
  handler: "files.purge" satisfies PlatformJob,
  run_as_user_id: null,
} as const;

const tenantInserts = [
  { table: HOST_PORT_TABLES.file, insert: insertFile },
  { table: HOST_PORT_TABLES.fileUsage, insert: insertFileUsage },
  { table: HOST_PORT_TABLES.notification, insert: insertNotification },
  { table: HOST_PORT_TABLES.notificationSetting, insert: insertNotificationSetting },
  { table: HOST_PORT_TABLES.schedule, insert: insertSchedule },
  { table: HOST_PORT_TABLES.jobRun, insert: insertJobRun },
  { table: HOST_PORT_TABLES.event, insert: insertEvent },
];

describe("every host port table", () => {
  test.each(tenantInserts)("$table requires an existing workspace", async ({ table, insert }) => {
    await expectViolation(
      (tx, workspaceId) => insert(tx, workspaceId),
      SQL_STATES.foreignKeyViolation,
      `${table}_workspace_id_organization_id_fk`,
    );
  });

  test.each(tenantInserts)("$table rows go with their workspace", async ({ table, insert }) => {
    await inTenant(async (tx, workspaceId) => {
      await insert(tx, workspaceId);
      await tx`delete from organization where id = ${workspaceId}`;
      const [row] = await tx<{ count: number }[]>`
        select count(*)::int as count from ${tx(table)} where workspace_id = ${workspaceId}`;
      expect(row).toEqual({ count: 0 });
    });
  });
});

describe("file", () => {
  rejectsEach(insertFile, [
    ["an unknown status", { status: "archived" }, "file_status_ck"],
    ["a negative size", { byte_size: -1 }, "file_byte_size_ck"],
    ["a record kind without an id", { record_kind: FIXTURE_KIND }, "file_record_ck"],
    ["an attached file with no attach time", { status: ATTACHED, ...RECORD }, "file_attached_ck"],
    [
      "an attached file with no record",
      { status: ATTACHED, attached_at: new Date() },
      "file_attached_ck",
    ],
    ["a stored file with no digest", { sha256: null }, "file_stored_ck"],
    ["a deleted status with no delete time", { status: "deleted" }, "file_deleted_ck"],
    ["a delete time on a live file", { deleted_at: new Date() }, "file_deleted_ck"],
  ]);

  test("accepts each status in its complete shape", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertFile(tx, workspaceId, { status: "pending" satisfies FileStatus, sha256: null });
      await insertFile(tx, workspaceId, { status: ATTACHED, ...RECORD, attached_at: new Date() });
      await insertFile(tx, workspaceId, {
        status: "deleted" satisfies FileStatus,
        deleted_at: new Date(),
      });
    });
  });

  test("allows one row per storage key", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertFile(tx, workspaceId, { storage_key: "ws/probe" });
        await insertFile(tx, workspaceId, { storage_key: "ws/probe" });
      },
      SQL_STATES.uniqueViolation,
      "file_storage_key_uq",
    );
  });
});

describe("file_usage", () => {
  rejectsEach(insertFileUsage, [
    ["negative usage", { used_bytes: -1 }, "file_usage_used_bytes_ck"],
  ]);

  test("starts at zero", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertFileUsage(tx, workspaceId);
      const [row] = await tx<{ used_bytes: string }[]>`
        select used_bytes from ${tx(HOST_PORT_TABLES.fileUsage)} where workspace_id = ${workspaceId}`;
      expect(Number(row?.used_bytes)).toBe(0);
    });
  });
});

describe("notification", () => {
  rejectsEach(insertNotification, [
    ["a subject kind without an id", { subject_kind: FIXTURE_KIND }, "notification_subject_ck"],
  ]);

  test("requires a known recipient", async () => {
    await expectTenantViolation(
      (tx, workspaceId) =>
        insertNotification(tx, workspaceId, { recipient_user_id: crypto.randomUUID() }),
      SQL_STATES.foreignKeyViolation,
      "notification_recipient_user_id_user_id_fk",
    );
  });

  test("collapses a repeated key per recipient and app", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const recipient = await insertUser(tx);
        const keyed: Row = { recipient_user_id: recipient, key: "daily" };
        await insertNotification(tx, workspaceId, keyed);
        await insertNotification(tx, workspaceId, keyed);
      },
      SQL_STATES.uniqueViolation,
      "notification_key_uq",
    );
  });

  test("allows unkeyed repeats, and the same key for another app or recipient", async () => {
    await inTenant(async (tx, workspaceId) => {
      const recipient = await insertUser(tx);
      await insertNotification(tx, workspaceId, { recipient_user_id: recipient });
      await insertNotification(tx, workspaceId, { recipient_user_id: recipient });
      await insertNotification(tx, workspaceId, { recipient_user_id: recipient, key: "daily" });
      await insertNotification(tx, workspaceId, {
        recipient_user_id: recipient,
        key: "daily",
        app: OTHER_APP,
      });
      await insertNotification(tx, workspaceId, { key: "daily" });
    });
  });
});

// Postgres cuts identifiers at 63 characters, so the generated key name reaches the error shortened.
const SETTING_PRIMARY_KEY = "notification_setting_workspace_id_user_id_app_category_channel_";

describe("notification_setting", () => {
  rejectsEach(insertNotificationSetting, [
    ["an unknown channel", { channel: "sms" }, "notification_setting_channel_ck"],
    ["an unknown category", { category: "gossip" }, "notification_setting_category_ck"],
  ]);

  test("allows one setting per member, app, category and channel", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const member: Row = { user_id: await insertUser(tx) };
        await insertNotificationSetting(tx, workspaceId, member);
        await insertNotificationSetting(tx, workspaceId, member);
      },
      SQL_STATES.uniqueViolation,
      SETTING_PRIMARY_KEY,
    );
  });
});

describe("schedule", () => {
  const RECURRING: ScheduleKind = "recurring";

  rejectsEach(insertSchedule, [
    ["an unknown kind", { kind: "hourly" }, "schedule_kind_ck"],
    ["an unknown status", { status: "paused" }, "schedule_status_ck"],
    ["a recurring schedule with no cron", { kind: RECURRING }, "schedule_cron_ck"],
    ["a one-shot schedule with a cron", { cron: "* * * * *" }, "schedule_cron_ck"],
  ]);

  test("accepts a recurring schedule with its cron", async () => {
    await inTenant((tx, workspaceId) =>
      insertSchedule(tx, workspaceId, { kind: RECURRING, cron: "0 9 * * *" }),
    );
  });

  test("allows one active schedule per app and key", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertSchedule(tx, workspaceId);
        await insertSchedule(tx, workspaceId);
      },
      SQL_STATES.uniqueViolation,
      "schedule_active_key_uq",
    );
  });

  test("allows the key again once the earlier schedule is finished, or under another app", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertSchedule(tx, workspaceId, { status: "cancelled" satisfies ScheduleStatus });
      await insertSchedule(tx, workspaceId, { status: "done" satisfies ScheduleStatus });
      await insertSchedule(tx, workspaceId);
      await insertSchedule(tx, workspaceId, { app: OTHER_APP });
    });
  });
});

describe("job_run", () => {
  const SUCCEEDED: JobRunStatus = "succeeded";

  rejectsEach(insertJobRun, [
    ["an unknown handler kind", { handler_kind: "webhook" }, "job_run_handler_kind_ck"],
    ["an unknown trigger kind", { trigger_kind: "manual" }, "job_run_trigger_kind_ck"],
    ["an unknown status", { status: "queued" }, "job_run_status_ck"],
    ["negative attempts", { attempts: -1 }, "job_run_attempts_ck"],
    ["negative recoveries", { recoveries: -1 }, "job_run_recoveries_ck"],
    ["an app job under the platform app", { app: PLATFORM_APP }, "job_run_platform_app_ck"],
    [
      "an unknown platform job",
      { ...PLATFORM_RUN, handler: "files.copy" },
      "job_run_platform_handler_ck",
    ],
    [
      "a platform run acting as a member",
      { ...PLATFORM_RUN, run_as_user_id: "user-probe" },
      "job_run_run_as_ck",
    ],
    ["an app run acting as no one", { run_as_user_id: null }, "job_run_run_as_ck"],
    ["a finished run with no finish time", { status: SUCCEEDED }, "job_run_finished_ck"],
    ["a finish time on an open run", { finished_at: new Date() }, "job_run_finished_ck"],
  ]);

  test("accepts a platform run and a finished run", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertJobRun(tx, workspaceId, PLATFORM_RUN);
      await insertJobRun(tx, workspaceId, { status: SUCCEEDED, finished_at: new Date() });
    });
  });

  test("creates one run per trigger, app and due time", async () => {
    const trigger: Row = { trigger_id: crypto.randomUUID(), due_at: new Date() };

    await inTenant(async (tx, workspaceId) => {
      await insertJobRun(tx, workspaceId, trigger);
      await insertJobRun(tx, workspaceId, { ...trigger, app: OTHER_APP });
      await insertJobRun(tx, workspaceId, { ...trigger, due_at: new Date(Date.now() + 60_000) });
    });

    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertJobRun(tx, workspaceId, trigger);
        await insertJobRun(tx, workspaceId, trigger);
      },
      SQL_STATES.uniqueViolation,
      "job_run_trigger_uq",
    );
  });
});

describe("event", () => {
  const NO_SUBJECT: Row = { subject_app: null, subject_kind: null, subject_id: null };

  rejectsEach(insertEvent, [
    ["an unknown actor kind", { actor_kind: "robot" }, "event_actor_kind_ck"],
    ["a partial subject", { subject_id: null }, "event_subject_ck"],
    ["data that is not an object", { data: sql.json([FIXTURE_APP]) }, "event_data_object_ck"],
    [
      "an unknown publisher audience",
      { publisher_audience: "everyone" },
      "event_publisher_audience_ck",
    ],
    ["negative hops", { hops: -1 }, "event_hops_ck"],
  ]);

  test("accepts an event with no subject", async () => {
    await inTenant((tx, workspaceId) => insertEvent(tx, workspaceId, NO_SUBJECT));
  });
});
