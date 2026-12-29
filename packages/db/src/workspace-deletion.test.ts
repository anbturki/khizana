import { afterAll, describe, expect, test } from "bun:test";
import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import { auditEvents, organization } from "./schemas";
import { constraintProbe } from "./testing/constraint-probe";
import { becomeAppRole, connectAsOwner, rolledBack } from "./testing/database";
import { insertWorkspace } from "./testing/fixtures";
import { HOST_TABLE_SEEDS } from "./testing/host-rows";

const sql = connectAsOwner();
const { inTenant } = constraintProbe(sql);

afterAll(async () => {
  await sql.end();
});

const WORKSPACE_COLUMN = "workspace_id";
const PUBLIC_SCHEMA = "public";
const WORKSPACE_TABLE = getTableName(organization);
// Append-only by design: the audit trail outlives the workspace it records.
const AUDIT_TABLE = getTableName(auditEvents);

async function workspaceTables(tx: TransactionSql): Promise<string[]> {
  const rows = await tx<{ table_name: string }[]>`
    select table_name from information_schema.columns
    where table_schema = ${PUBLIC_SCHEMA}
      and column_name = ${WORKSPACE_COLUMN}
      and table_name <> ${AUDIT_TABLE}`;
  return rows.map((row) => row.table_name).sort();
}

async function rowCounts(
  tx: TransactionSql,
  tables: readonly string[],
  workspaceId: string,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of tables) {
    const [row] = await tx<{ count: number }[]>`
      select count(*)::int as count from ${tx(table)} where ${tx(WORKSPACE_COLUMN)} = ${workspaceId}`;
    counts[table] = row?.count ?? 0;
  }
  return counts;
}

function emptyCounts(tables: readonly string[]): Record<string, number> {
  return Object.fromEntries(tables.map((table) => [table, 0]));
}

describe("deleting a workspace", () => {
  test("every table with a workspace_id has a seed", async () => {
    const seeded = HOST_TABLE_SEEDS.map((entry) => entry.table).sort();
    await rolledBack(sql, async (tx) => {
      expect(await workspaceTables(tx)).toEqual(seeded);
    });
  });

  test.each(
    HOST_TABLE_SEEDS,
  )("removes its $table rows and leaves no row in any workspace table", async ({ table, seed }) => {
    await inTenant(async (tx, workspaceId) => {
      const tables = await workspaceTables(tx);
      const keptWorkspaceId = crypto.randomUUID();
      await insertWorkspace(tx, keptWorkspaceId);
      await seed(tx, workspaceId);
      await seed(tx, keptWorkspaceId);
      await becomeAppRole(tx);

      expect((await rowCounts(tx, [table], workspaceId))[table]).toBeGreaterThan(0);

      await tx`delete from ${tx(WORKSPACE_TABLE)} where id = ${workspaceId}`;

      expect(await rowCounts(tx, tables, workspaceId)).toEqual(emptyCounts(tables));
      expect((await rowCounts(tx, [table], keptWorkspaceId))[table]).toBeGreaterThan(0);
    });
  });
});
