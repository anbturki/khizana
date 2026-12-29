import { afterAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { countPendingMigrations } from "@anbase/db";
import type { TransactionSql } from "postgres";
import {
  APP_ROLE,
  becomeAppRole,
  connectAsOwner,
  insertUser,
  rolledBack as rolledBackOn,
  SQL_STATES,
} from "./testing/database";
import { withWorkspace } from "./testing/fixtures";
import { HOST_TABLE_SEEDS } from "./testing/host-rows";

const MIGRATIONS_FOLDER = join(import.meta.dir, "../drizzle");

const sql = connectAsOwner();

afterAll(async () => {
  await sql.end();
});

const rolledBack = (work: (tx: TransactionSql) => Promise<unknown>) => rolledBackOn(sql, work);

async function createProbeTable(tx: TransactionSql): Promise<void> {
  await tx`create table public.grant_probe (id text primary key, note text)`;
}

const DENIED = { code: SQL_STATES.insufficientPrivilege };

describe(`${APP_ROLE} role`, () => {
  test("has no elevated attributes", async () => {
    const [role] = await sql<
      { rolsuper: boolean; rolbypassrls: boolean; rolcreaterole: boolean; rolcreatedb: boolean }[]
    >`select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname = ${APP_ROLE}`;

    expect(role).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      rolcreatedb: false,
    });
  });
});

describe(`${APP_ROLE} DML on existing tables`, () => {
  test("select, insert, update and delete are granted", async () => {
    await rolledBack(async (tx) => {
      await becomeAppRole(tx);
      const id = await insertUser(tx);
      await tx`update "user" set name = 'renamed' where id = ${id}`;
      const [row] = await tx<{ name: string }[]>`select name from "user" where id = ${id}`;
      expect(row).toEqual({ name: "renamed" });
      await tx`delete from "user" where id = ${id}`;
    });
  });

  test("truncate is denied, while the owner may", async () => {
    await rolledBack((tx) => tx`truncate "verification"`);

    const asApp = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await tx`truncate "verification"`;
    });
    await expect(asApp).rejects.toMatchObject(DENIED);
  });
});

describe(`${APP_ROLE} DDL`, () => {
  test("create table in public is denied, while the owner may", async () => {
    await rolledBack(createProbeTable);

    const asApp = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await createProbeTable(tx);
    });
    await expect(asApp).rejects.toMatchObject(DENIED);
  });

  test("drop and alter of an existing table are denied", async () => {
    const drop = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await tx`drop table "verification"`;
    });
    await expect(drop).rejects.toMatchObject(DENIED);

    const alter = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await tx`alter table "verification" add column probe text`;
    });
    await expect(alter).rejects.toMatchObject(DENIED);
  });
});

describe("tables created by later migrations", () => {
  test("inherit DML for the app role through default privileges", async () => {
    await rolledBack(async (tx) => {
      await createProbeTable(tx);
      await becomeAppRole(tx);
      await tx`insert into public.grant_probe (id) values ('a')`;
      await tx`update public.grant_probe set note = 'b' where id = 'a'`;
      await tx`delete from public.grant_probe where id = 'a'`;
    });
  });

  test("revoking update and delete leaves the table append-only for the app role", async () => {
    const appendOnly = async (tx: TransactionSql) => {
      await createProbeTable(tx);
      await tx`revoke update, delete on public.grant_probe from ${tx(APP_ROLE)}`;
      await becomeAppRole(tx);
      await tx`insert into public.grant_probe (id) values ('a')`;
      const ids = await tx<{ id: string }[]>`select id from public.grant_probe`;
      expect(ids.map((probe) => probe.id)).toEqual(["a"]);
    };

    await rolledBack(appendOnly);

    const update = rolledBack(async (tx) => {
      await appendOnly(tx);
      await tx`update public.grant_probe set note = 'b'`;
    });
    await expect(update).rejects.toMatchObject(DENIED);

    const remove = rolledBack(async (tx) => {
      await appendOnly(tx);
      await tx`delete from public.grant_probe`;
    });
    await expect(remove).rejects.toMatchObject(DENIED);
  });
});

describe(`${APP_ROLE} DML on host tables`, () => {
  test.each(HOST_TABLE_SEEDS)("$table: select, insert, update and delete are granted", async ({
    table,
    seed,
  }) => {
    await rolledBack(async (tx) => {
      const workspaceId = crypto.randomUUID();
      await becomeAppRole(tx);
      await withWorkspace(seed)(tx, workspaceId);
      const [row] = await tx<{ count: number }[]>`
        select count(*)::int as count from ${tx(table)} where workspace_id = ${workspaceId}`;
      expect(row).toEqual({ count: 1 });
      await tx`update ${tx(table)} set workspace_id = workspace_id where workspace_id = ${workspaceId}`;
      await tx`delete from ${tx(table)} where workspace_id = ${workspaceId}`;
    });
  });

  test.each(HOST_TABLE_SEEDS)("$table: a role without the grant is denied", async ({
    table,
    seed,
  }) => {
    const ungranted = rolledBack(async (tx) => {
      await tx`revoke select, insert, update, delete on ${tx(table)} from ${tx(APP_ROLE)}`;
      await becomeAppRole(tx);
      await withWorkspace(seed)(tx, crypto.randomUUID());
    });
    await expect(ungranted).rejects.toMatchObject(DENIED);
  });
});

describe("migration ledger", () => {
  test("the startup guard can count pending migrations as the app role", async () => {
    const reserved = await sql.reserve();
    try {
      await reserved`set role ${reserved(APP_ROLE)}`;
      const pending = await countPendingMigrations({
        client: reserved,
        migrationsFolder: MIGRATIONS_FOLDER,
      })();
      expect(pending).toBe(0);
    } finally {
      await reserved`reset role`;
      reserved.release();
    }
  });

  test("the app role cannot write to the ledger", async () => {
    const forge = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      await tx`insert into drizzle.__drizzle_migrations (hash, created_at) values ('forged', 0)`;
    });
    await expect(forge).rejects.toMatchObject(DENIED);
  });
});
