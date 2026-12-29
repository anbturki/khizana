import postgres, { type Sql, type TransactionSql } from "postgres";

export const APP_ROLE = "khizana_app";

export const SQL_STATES = {
  notNullViolation: "23502",
  foreignKeyViolation: "23503",
  uniqueViolation: "23505",
  checkViolation: "23514",
  insufficientPrivilege: "42501",
} as const;

// DATABASE_URL connects as the app role; the owner URL is the one drizzle-kit migrates with.
const OWNER_URL_ENV = "DATABASE_MIGRATION_URL";

export function connectAsOwner(): Sql {
  const ownerUrl = process.env[OWNER_URL_ENV];
  if (!ownerUrl) {
    throw new Error(`${OWNER_URL_ENV} must point at a migrated database as the owner role`);
  }
  return postgres(ownerUrl, { max: 1, onnotice: () => {} });
}

class Rollback extends Error {}

export async function rolledBack(
  sql: Sql,
  work: (tx: TransactionSql) => Promise<unknown>,
): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await work(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

export async function becomeAppRole(tx: TransactionSql): Promise<void> {
  await tx`set local role ${tx(APP_ROLE)}`;
}

export async function insertUser(tx: TransactionSql): Promise<string> {
  const id = crypto.randomUUID();
  await tx`insert into "user" (id, name, email) values (${id}, 'grant probe', ${`${id}@example.test`})`;
  return id;
}
