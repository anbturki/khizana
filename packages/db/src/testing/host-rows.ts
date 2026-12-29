import type {
  ActivationPolicy,
  BackupSnapshotStatus,
  BackupTargetKind,
  HostLinkKind,
  HostPermission,
  InstallationStatus,
  LinkOrigin,
  MemberChoice,
  MiniAppAudience,
  SearchLanguage,
} from "@khizana/shared/host";
import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import {
  backupSnapshot,
  link,
  mailDomain,
  mailDomainProvision,
  mcpConnection,
  miniAppInstallation,
  miniAppMemberChoice,
  searchDocument,
  searchSection,
} from "../host";
import { apikey } from "../schemas";
import { insertUser } from "./database";
import { FIXTURE_ACTOR, FIXTURE_APP, FIXTURE_KIND, type Row, type Seed } from "./fixtures";
import {
  HOST_PAGE_TABLES,
  insertPageVersion,
  insertSpacePin,
  insertSpaceSeed,
} from "./host-page-rows";
import {
  HOST_PORT_TABLES,
  insertAppRecord,
  insertEvent,
  insertFile,
  insertFileUsage,
  insertImportRun,
  insertJobRun,
  insertNotification,
  insertNotificationSetting,
  insertPushSubscription,
  insertReminderSatisfaction,
  insertReminderSetting,
  insertReviewCard,
  insertReviewLog,
  insertSchedule,
} from "./host-port-rows";
import { HOST_WIDGET_TABLES, insertHomeLayout, insertHomeWidget } from "./host-widget-rows";

const FIXTURE_VERSION = "1.0.0";

export const HOST_TABLES = {
  installation: getTableName(miniAppInstallation),
  memberChoice: getTableName(miniAppMemberChoice),
  link: getTableName(link),
  searchDocument: getTableName(searchDocument),
  searchSection: getTableName(searchSection),
  mcpConnection: getTableName(mcpConnection),
  backupSnapshot: getTableName(backupSnapshot),
  mailDomain: getTableName(mailDomain),
  mailDomainProvision: getTableName(mailDomainProvision),
  ...HOST_PORT_TABLES,
  ...HOST_PAGE_TABLES,
  ...HOST_WIDGET_TABLES,
} as const;

const APIKEY_TABLE = getTableName(apikey);

export async function insertInstallation(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const now = new Date();
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    status: "installed" satisfies InstallationStatus,
    audience: "all_members" satisfies MiniAppAudience,
    activation_policy: "opt_in" satisfies ActivationPolicy,
    settings: tx.json({ greeting: "hi" }),
    granted_permissions: ["references.read"] satisfies HostPermission[],
    granted_for_version: FIXTURE_VERSION,
    granted_by: FIXTURE_ACTOR,
    granted_at: now,
    installed_version: FIXTURE_VERSION,
    installed_by: FIXTURE_ACTOR,
    status_changed_at: now,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_TABLES.installation)} ${tx(row)}`;
}

export async function insertMemberChoice(
  tx: TransactionSql,
  workspaceId: string,
  userId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    user_id: userId,
    choice: "shown" satisfies MemberChoice,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_TABLES.memberChoice)} ${tx(row)}`;
}

export async function insertLink(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<string> {
  const row: Row = {
    workspace_id: workspaceId,
    from_app: FIXTURE_APP,
    from_kind: FIXTURE_KIND,
    from_id: "granted-1",
    to_app: FIXTURE_APP,
    to_kind: FIXTURE_KIND,
    to_id: "granted-2",
    kind: "mentions" satisfies HostLinkKind,
    origin: "mention" satisfies LinkOrigin,
    created_by: FIXTURE_ACTOR,
    ...overrides,
  };
  const [inserted] = await tx<
    { id: string }[]
  >`insert into ${tx(HOST_TABLES.link)} ${tx(row)} returning id`;
  if (!inserted) throw new Error("link insert returned no row");
  return inserted.id;
}

export async function insertSearchDocument(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    kind: FIXTURE_KIND,
    resource_id: "granted-1",
    title: "Probe",
    body: "probe body",
    tags: ["probe"],
    language: "simple" satisfies SearchLanguage,
    search_vector: "probe",
    resource_updated_at: new Date(),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_TABLES.searchDocument)} ${tx(row)}`;
}

export async function insertSearchSection(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    app: FIXTURE_APP,
    kind: FIXTURE_KIND,
    resource_id: "granted-1",
    section_id: "probe",
    title: "Probe",
    body: "probe body",
    tags: [],
    language: "simple" satisfies SearchLanguage,
    search_vector: "probe",
    resource_updated_at: new Date(),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_TABLES.searchSection)} ${tx(row)}`;
}

export async function insertInstalledMemberChoice(
  tx: TransactionSql,
  workspaceId: string,
): Promise<string> {
  const userId = await insertUser(tx);
  await insertInstallation(tx, workspaceId);
  await insertMemberChoice(tx, workspaceId, userId);
  return userId;
}

/** A connection needs its member and key rows; both are made here. */
export async function insertMcpConnection(tx: TransactionSql, workspaceId: string): Promise<void> {
  const userId = await insertUser(tx);
  const now = new Date();
  const keyId = crypto.randomUUID();
  const key: Row = {
    id: keyId,
    reference_id: userId,
    key: keyId,
    created_at: now,
    updated_at: now,
  };
  await tx`insert into ${tx(APIKEY_TABLE)} ${tx(key)}`;
  const connection: Row = {
    workspace_id: workspaceId,
    user_id: userId,
    api_key_id: keyId,
    name: "probe",
    scopes: ["read"],
  };
  await tx`insert into ${tx(HOST_TABLES.mcpConnection)} ${tx(connection)}`;
}

export async function insertBackupSnapshot(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    run_id: "run-1",
    snapshot_date: "2026-11-19",
    target: "s3" satisfies BackupTargetKind,
    status: "succeeded" satisfies BackupSnapshotStatus,
    object_count: 1,
    byte_count: 1,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_TABLES.backupSnapshot)} ${tx(row)}`;
}

export async function insertMailDomain(tx: TransactionSql, workspaceId: string): Promise<void> {
  const row: Row = {
    name: `${workspaceId}.example.test`,
    workspace_id: workspaceId,
    app: FIXTURE_APP,
  };
  await tx`insert into ${tx(HOST_TABLES.mailDomain)} ${tx(row)}`;
}

export async function insertMailDomainProvision(
  tx: TransactionSql,
  workspaceId: string,
): Promise<void> {
  const row: Row = {
    name: `${workspaceId}.provisioned.example.test`,
    workspace_id: workspaceId,
    zone_id: "zone-fixture",
  };
  await tx`insert into ${tx(HOST_TABLES.mailDomainProvision)} ${tx(row)}`;
}

/** Each seed writes one row of its table into a workspace that already exists. */
export interface HostTableSeed {
  readonly table: string;
  readonly seed: Seed;
}

export const HOST_TABLE_SEEDS: HostTableSeed[] = [
  { table: HOST_TABLES.installation, seed: insertInstallation },
  { table: HOST_TABLES.memberChoice, seed: insertInstalledMemberChoice },
  { table: HOST_TABLES.link, seed: insertLink },
  { table: HOST_TABLES.searchDocument, seed: insertSearchDocument },
  { table: HOST_TABLES.searchSection, seed: insertSearchSection },
  { table: HOST_TABLES.mcpConnection, seed: insertMcpConnection },
  { table: HOST_TABLES.backupSnapshot, seed: insertBackupSnapshot },
  { table: HOST_TABLES.mailDomain, seed: insertMailDomain },
  { table: HOST_TABLES.mailDomainProvision, seed: insertMailDomainProvision },
  { table: HOST_TABLES.file, seed: insertFile },
  { table: HOST_TABLES.fileUsage, seed: insertFileUsage },
  { table: HOST_TABLES.notification, seed: insertNotification },
  { table: HOST_TABLES.notificationSetting, seed: insertNotificationSetting },
  { table: HOST_TABLES.pushSubscription, seed: insertPushSubscription },
  { table: HOST_TABLES.reminderSetting, seed: insertReminderSetting },
  { table: HOST_TABLES.reminderSatisfaction, seed: insertReminderSatisfaction },
  { table: HOST_TABLES.importRun, seed: insertImportRun },
  { table: HOST_TABLES.appRecord, seed: insertAppRecord },
  { table: HOST_TABLES.reviewCard, seed: insertReviewCard },
  { table: HOST_TABLES.reviewLog, seed: insertReviewLog },
  { table: HOST_TABLES.schedule, seed: insertSchedule },
  { table: HOST_TABLES.jobRun, seed: insertJobRun },
  { table: HOST_TABLES.event, seed: insertEvent },
  { table: HOST_TABLES.space, seed: insertSpaceSeed },
  { table: HOST_TABLES.page, seed: insertSpaceSeed },
  { table: HOST_TABLES.spacePin, seed: insertSpacePin },
  { table: HOST_TABLES.pageVersion, seed: insertPageVersion },
  { table: HOST_TABLES.homeWidget, seed: insertHomeWidget },
  { table: HOST_TABLES.homeLayout, seed: insertHomeLayout },
];
