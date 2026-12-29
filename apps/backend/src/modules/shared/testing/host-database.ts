import { database, organization } from "@khizana/db";
import type { HostDb, HostDbExecutor } from "@khizana/db/host";
import { TransactionRollbackError } from "drizzle-orm";
import { workspaces } from "./workspaces";

/** Two fresh workspace rows: every host table references its workspace. */
export async function seedWorkspaces(exec: HostDbExecutor): Promise<{ a: string; b: string }> {
  const ids = workspaces();
  const createdAt = new Date();
  const rows = [ids.a, ids.b].map((id) => ({ id, name: id, slug: `ws-${id}`, createdAt }));
  await exec.insert(organization).values(rows);
  return ids;
}

/** Runs `work` in a transaction that is always rolled back, so tests leave no rows. */
export async function inRolledBackTransaction(
  work: (exec: HostDbExecutor) => Promise<void>,
): Promise<void> {
  try {
    await database.db.transaction(async (tx) => {
      await work(tx);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
}

/**
 * Hands `work` a database whose own transactions are savepoints inside one outer transaction
 * that is always rolled back: a whole host can run against it and leave no rows.
 */
export async function inRolledBackHostDb(work: (db: HostDb) => Promise<void>): Promise<void> {
  try {
    await database.db.transaction(async (tx) => {
      await work(tx);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
}
