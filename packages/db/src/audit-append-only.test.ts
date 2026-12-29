import { afterAll, describe, expect, test } from "bun:test";
import type { ActorKind, AuditSource } from "@khizana/shared/host";
import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import { auditEvents } from "./schemas/audit";
import {
  APP_ROLE,
  becomeAppRole,
  connectAsOwner,
  rolledBack as rolledBackOn,
  SQL_STATES,
} from "./testing/database";

const AUDIT_TABLE = getTableName(auditEvents);
const ROW_TRIGGER = `${AUDIT_TABLE}_no_update_delete`;
const PROBE_ACTOR: ActorKind = "system";
const PROBE_SOURCE: AuditSource = "job";

const NOT_GRANTED = {
  code: SQL_STATES.insufficientPrivilege,
  message: `permission denied for table ${AUDIT_TABLE}`,
};
const APPEND_ONLY = {
  code: SQL_STATES.insufficientPrivilege,
  message: expect.stringContaining("the audit log is append-only"),
};

const sql = connectAsOwner();

afterAll(async () => {
  await sql.end();
});

const rolledBack = (work: (tx: TransactionSql) => Promise<unknown>) => rolledBackOn(sql, work);

async function insertAuditEvent(tx: TransactionSql): Promise<string> {
  const [row] = await tx<{ id: string }[]>`
    insert into ${tx(AUDIT_TABLE)} (workspace_id, action, actor_kind, actor_id, surface, request_id, version)
    values (${crypto.randomUUID()}, 'probe.recorded', ${PROBE_ACTOR}, 'grant-probe', ${PROBE_SOURCE}, ${crypto.randomUUID()}, 1)
    returning id`;
  if (!row) throw new Error("insert returned no row");
  return row.id;
}

interface Mutation {
  name: string;
  run: (tx: TransactionSql, id: string) => Promise<unknown>;
}

const MUTATIONS: Mutation[] = [
  {
    name: "update",
    run: (tx, id) => tx`update ${tx(AUDIT_TABLE)} set action = 'probe.rewritten' where id = ${id}`,
  },
  { name: "delete", run: (tx, id) => tx`delete from ${tx(AUDIT_TABLE)} where id = ${id}` },
  { name: "truncate", run: (tx) => tx`truncate ${tx(AUDIT_TABLE)}` },
];

describe(`${AUDIT_TABLE} as ${APP_ROLE}`, () => {
  test("insert and select are granted", async () => {
    await rolledBack(async (tx) => {
      await becomeAppRole(tx);
      const id = await insertAuditEvent(tx);
      const rows = await tx<{ id: string }[]>`select id from ${tx(AUDIT_TABLE)} where id = ${id}`;
      expect(rows.map((row) => row.id)).toEqual([id]);
    });
  });

  test.each(MUTATIONS)("$name is not granted", async ({ run }) => {
    const mutate = rolledBack(async (tx) => {
      await becomeAppRole(tx);
      const id = await insertAuditEvent(tx);
      await run(tx, id);
    });
    await expect(mutate).rejects.toMatchObject(NOT_GRANTED);
  });

  test("with update and delete granted back, the trigger still refuses them", async () => {
    const mutate = rolledBack(async (tx) => {
      await tx`grant update, delete on ${tx(AUDIT_TABLE)} to ${tx(APP_ROLE)}`;
      await becomeAppRole(tx);
      const id = await insertAuditEvent(tx);
      await tx`update ${tx(AUDIT_TABLE)} set action = 'probe.rewritten' where id = ${id}`;
    });
    await expect(mutate).rejects.toMatchObject(APPEND_ONLY);
  });

  test("negative control: with the grant back and the trigger off, the same update succeeds", async () => {
    await rolledBack(async (tx) => {
      await tx`grant update, delete on ${tx(AUDIT_TABLE)} to ${tx(APP_ROLE)}`;
      await tx`alter table ${tx(AUDIT_TABLE)} disable trigger ${tx(ROW_TRIGGER)}`;
      await becomeAppRole(tx);
      const id = await insertAuditEvent(tx);
      const updated =
        await tx`update ${tx(AUDIT_TABLE)} set action = 'probe.rewritten' where id = ${id}`;
      expect(updated.count).toBe(1);
      const deleted = await tx`delete from ${tx(AUDIT_TABLE)} where id = ${id}`;
      expect(deleted.count).toBe(1);
    });
  });
});

describe(`${AUDIT_TABLE} as the owner`, () => {
  test.each(MUTATIONS)("$name is refused by the append-only trigger", async ({ run }) => {
    const mutate = rolledBack(async (tx) => {
      const id = await insertAuditEvent(tx);
      await run(tx, id);
    });
    await expect(mutate).rejects.toMatchObject(APPEND_ONLY);
  });
});
