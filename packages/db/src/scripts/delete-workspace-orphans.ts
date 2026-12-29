import { parseArgs } from "node:util";
import { createPostgresDb } from "@anbase/db";
import { createLogger } from "@anbase/logger";
import { eq, getTableName, notExists } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { type HostDbExecutor, link, miniAppInstallation, searchDocument } from "../host";
import { organization } from "../schemas";

// These tables had no workspace foreign key before migration 0012, which validates every existing row.
const ORPHAN_PRONE_TABLES = [miniAppInstallation, link, searchDocument];

const OWNER_URL_ENV = "DATABASE_MIGRATION_URL";

export type OrphanCounts = Record<string, number>;

function workspaceIsGone(exec: HostDbExecutor, workspaceId: PgColumn) {
  return notExists(
    exec.select({ id: organization.id }).from(organization).where(eq(organization.id, workspaceId)),
  );
}

export async function countWorkspaceOrphans(exec: HostDbExecutor): Promise<OrphanCounts> {
  const counts: OrphanCounts = {};
  for (const table of ORPHAN_PRONE_TABLES) {
    counts[getTableName(table)] = await exec.$count(
      table,
      workspaceIsGone(exec, table.workspaceId),
    );
  }
  return counts;
}

export async function deleteWorkspaceOrphans(exec: HostDbExecutor): Promise<OrphanCounts> {
  const counts: OrphanCounts = {};
  for (const table of ORPHAN_PRONE_TABLES) {
    const removed = await exec
      .delete(table)
      .where(workspaceIsGone(exec, table.workspaceId))
      .returning({ workspaceId: table.workspaceId });
    counts[getTableName(table)] = removed.length;
  }
  return counts;
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  const dryRun = values["dry-run"];
  const url = process.env[OWNER_URL_ENV];
  if (!url) throw new Error(`${OWNER_URL_ENV} must point at the database to clean`);

  const logger = createLogger({ name: "db-workspace-orphans" });
  const { db, queryClient } = createPostgresDb({ url, schema: {}, options: { max: 1 } });
  try {
    if (dryRun) {
      logger.info({ dryRun, orphans: await countWorkspaceOrphans(db) }, "workspace orphans found");
      return;
    }
    const removed = await db.transaction((tx) => deleteWorkspaceOrphans(tx));
    logger.info({ dryRun, orphans: removed }, "workspace orphans deleted");
  } finally {
    await queryClient.end();
  }
}

if (import.meta.main) await main();
