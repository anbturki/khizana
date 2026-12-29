import { join } from "node:path";
import { createLogger } from "@anbase/logger";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const FAILED = 1;
const APP_ROLE = "khizana_app";
const MIGRATIONS = process.env.MIGRATIONS_DIR ?? join(import.meta.dir, "..", "..", "drizzle");

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is not set.`);
  return value;
}

/** Gives the app its own login, which reads and writes rows and can never change a table. */
async function prepareAppRole(sql: postgres.Sql, password: string): Promise<void> {
  const [found] = await sql`select 1 from pg_roles where rolname = ${APP_ROLE}`;
  const verb = found === undefined ? "CREATE" : "ALTER";
  const [statement] = await sql<{ text: string }[]>`
    select format(
      '%s ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
      ${verb}::text, ${APP_ROLE}::text, ${password}::text
    ) as text`;
  if (statement === undefined) throw new Error("Postgres returned no role statement.");
  await sql.unsafe(statement.text);
}

async function main(): Promise<void> {
  const logger = createLogger({ name: "migrate", level: "info" });
  const sql = postgres(required("DATABASE_MIGRATION_URL"), { max: 1, onnotice: () => {} });
  try {
    await prepareAppRole(sql, required("DATABASE_APP_ROLE_PASSWORD"));
    await migrate(drizzle(sql), { migrationsFolder: MIGRATIONS });
    logger.info("database is up to date");
  } catch (error) {
    // A driver error carries the failing statement, which can hold the role's password.
    const { code, message } = error as { code?: string; message?: string };
    logger.fatal({ code, message }, "database could not be prepared");
    process.exitCode = FAILED;
  } finally {
    await sql.end();
  }
}

await main();
