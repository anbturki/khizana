import { afterAll, describe, expect, test } from "bun:test";
import postgres, { type TransactionSql } from "postgres";

// Runs against a migrated database, connecting as the owner role that ran the
// migrations; each test switches to the app role inside a rolled-back
// transaction, which needs the owner to hold SET on it (a superuser does).
const APP_ROLE = "khizana_app";
const SCHEMA = "public";
const OWNER_URL_ENV = "DATABASE_MIGRATION_URL";
const LEDGER = "drizzle.__drizzle_migrations";
const PROBE_TABLE = `${SCHEMA}.anbase_grant_probe`;
const DENIED = { code: "42501" };

const ownerUrl = process.env[OWNER_URL_ENV];
if (!ownerUrl) {
  throw new Error(`${OWNER_URL_ENV} must point at a migrated database as the owner role`);
}

const sql = postgres(ownerUrl, { max: 1, onnotice: () => {} });

afterAll(async () => {
  await sql.end();
});

class Rollback extends Error {}

async function rolledBack(work: (tx: TransactionSql) => Promise<unknown>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await work(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

async function becomeAppRole(tx: TransactionSql): Promise<void> {
  await tx`set local role ${tx(APP_ROLE)}`;
}

async function createProbeTable(tx: TransactionSql): Promise<void> {
  await tx`create table ${tx(PROBE_TABLE)} (id serial primary key, note text)`;
}

describe(`${APP_ROLE} role`, () => {
  test("has no elevated attributes", async () => {
    const [role] = await sql<
      {
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
      }[]
    >`select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname = ${APP_ROLE}`;

    expect(role).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      rolcreatedb: false,
    });
  });

  test("can read every existing table in the schema", async () => {
    const unreadable = await sql<{ tablename: string }[]>`
      select tablename from pg_tables
      where schemaname = ${SCHEMA}
        and not has_table_privilege(${APP_ROLE}, format('%I.%I', schemaname, tablename), 'SELECT')`;
    expect(unreadable.map((row) => row.tablename)).toEqual([]);
  });
});

describe("tables created by later migrations", () => {
  test("grant select, insert, update and delete through default privileges", async () => {
    await rolledBack(async (tx) => {
      await createProbeTable(tx);
      await becomeAppRole(tx);
      await tx`insert into ${tx(PROBE_TABLE)} (note) values ('a')`;
      await tx`update ${tx(PROBE_TABLE)} set note = 'b'`;
      const notes = await tx<{ note: string }[]>`select note from ${tx(PROBE_TABLE)}`;
      expect(notes.map((row) => row.note)).toEqual(["b"]);
      await tx`delete from ${tx(PROBE_TABLE)}`;
    });
  });

  test("revoking update and delete leaves a table append-only", async () => {
    const appendOnly = async (tx: TransactionSql) => {
      await createProbeTable(tx);
      await tx`revoke update, delete on ${tx(PROBE_TABLE)} from ${tx(APP_ROLE)}`;
      await becomeAppRole(tx);
      await tx`insert into ${tx(PROBE_TABLE)} (note) values ('a')`;
    };
    await rolledBack(appendOnly);

    const update = rolledBack(async (tx) => {
      await appendOnly(tx);
      await tx`update ${tx(PROBE_TABLE)} set note = 'b'`;
    });
    await expect(update).rejects.toMatchObject(DENIED);

    const remove = rolledBack(async (tx) => {
      await appendOnly(tx);
      await tx`delete from ${tx(PROBE_TABLE)}`;
    });
    await expect(remove).rejects.toMatchObject(DENIED);
  });
});

describe(`${APP_ROLE} DDL`, () => {
  test("truncate is denied, while the owner may", async () => {
    await rolledBack(async (tx) => {
      await createProbeTable(tx);
      await tx`truncate ${tx(PROBE_TABLE)}`;
    });

    const asApp = rolledBack(async (tx) => {
      await createProbeTable(tx);
      await becomeAppRole(tx);
      await tx`truncate ${tx(PROBE_TABLE)}`;
    });
    await expect(asApp).rejects.toMatchObject(DENIED);
  });

  test("drop and alter of an existing table are denied", async () => {
    const drop = rolledBack(async (tx) => {
      await createProbeTable(tx);
      await becomeAppRole(tx);
      await tx`drop table ${tx(PROBE_TABLE)}`;
    });
    await expect(drop).rejects.toMatchObject(DENIED);

    const alter = rolledBack(async (tx) => {
      await createProbeTable(tx);
      await becomeAppRole(tx);
      await tx`alter table ${tx(PROBE_TABLE)} add column probe text`;
    });
    await expect(alter).rejects.toMatchObject(DENIED);
  });

  test("create table in the schema is denied, while the owner may", async () => {
    await rolledBack(createProbeTable);

    const asApp = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await createProbeTable(tx);
    });
    await expect(asApp).rejects.toMatchObject(DENIED);
  });
});

describe("migration ledger", () => {
  test("the app role can read the ledger", async () => {
    await rolledBack(async (tx) => {
      await becomeAppRole(tx);
      const [row] = await tx<{ count: number }[]>`
        select count(*)::int as count from ${tx(LEDGER)}`;
      expect(row?.count).toBeGreaterThan(0);
    });
  });

  test("the app role cannot write to the ledger", async () => {
    const forge = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await tx`insert into ${tx(LEDGER)} (hash, created_at) values ('forged', 0)`;
    });
    await expect(forge).rejects.toMatchObject(DENIED);
  });
});
