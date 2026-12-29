import { getTableName } from "drizzle-orm";
import type postgres from "postgres";
import type { TransactionSql } from "postgres";
import { organization } from "../schemas";

export type Row = Record<string, postgres.SerializableParameter>;

export type Seed = (tx: TransactionSql, workspaceId: string) => Promise<unknown>;

export const FIXTURE_APP = "fixture";
export const FIXTURE_ACTOR = "user-probe";
export const FIXTURE_KIND = "probe";

const WORKSPACE_TABLE = getTableName(organization);

export async function insertWorkspace(tx: TransactionSql, workspaceId: string): Promise<void> {
  const workspace: Row = {
    id: workspaceId,
    name: "probe",
    slug: workspaceId,
    created_at: new Date(),
  };
  await tx`insert into ${tx(WORKSPACE_TABLE)} ${tx(workspace)}`;
}

export function withWorkspace(seed: Seed): Seed {
  return async (tx, workspaceId) => {
    await insertWorkspace(tx, workspaceId);
    return seed(tx, workspaceId);
  };
}
