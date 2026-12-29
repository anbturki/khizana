import { afterAll, describe, expect, test } from "bun:test";
import type { TargetState } from "@khizana/shared/host";
import { constraintProbe } from "./testing/constraint-probe";
import { connectAsOwner, insertUser, SQL_STATES } from "./testing/database";
import { FIXTURE_APP, withWorkspace } from "./testing/fixtures";
import {
  insertEvent,
  insertFile,
  insertJobRun,
  insertNotification,
  insertSchedule,
} from "./testing/host-port-rows";
import {
  HOST_TABLE_SEEDS,
  HOST_TABLES,
  insertInstallation,
  insertLink,
  insertMemberChoice,
  insertSearchDocument,
} from "./testing/host-rows";

const sql = connectAsOwner();
const { inWorkspace, inTenant, expectViolation, expectTenantViolation } = constraintProbe(sql);

afterAll(async () => {
  await sql.end();
});

const OTHER_APP = "other";

describe("every host table", () => {
  test.each(HOST_TABLE_SEEDS)("$table accepts a valid row", async ({ seed }) => {
    await inTenant(seed);
  });

  test.each(HOST_TABLE_SEEDS)("$table rejects a null workspace_id", async ({ table }) => {
    const insert = inWorkspace((tx) => tx`insert into ${tx(table)} (workspace_id) values (null)`);
    await expect(insert).rejects.toMatchObject({
      code: SQL_STATES.notNullViolation,
      column_name: "workspace_id",
    });
  });

  const workspaceRows = [
    { table: HOST_TABLES.installation, seed: insertInstallation },
    { table: HOST_TABLES.link, seed: insertLink },
    { table: HOST_TABLES.searchDocument, seed: insertSearchDocument },
  ];

  test.each(workspaceRows)("$table requires an existing workspace", async ({ table, seed }) => {
    await expectViolation(
      seed,
      SQL_STATES.foreignKeyViolation,
      `${table}_workspace_id_organization_id_fk`,
    );
  });

  const withIds = [
    { table: HOST_TABLES.installation, seed: insertInstallation },
    { table: HOST_TABLES.link, seed: insertLink },
    { table: HOST_TABLES.file, seed: insertFile },
    { table: HOST_TABLES.notification, seed: insertNotification },
    { table: HOST_TABLES.schedule, seed: insertSchedule },
    { table: HOST_TABLES.jobRun, seed: insertJobRun },
    { table: HOST_TABLES.event, seed: insertEvent },
  ];

  test.each(withIds)("$table ids are random v4 uuids", async ({ table, seed }) => {
    await inTenant(async (tx, workspaceId) => {
      await seed(tx, workspaceId);
      const [row] = await tx<{ version: number }[]>`
        select get_byte(uuid_send(id), 6) >> 4 as version from ${tx(table)}
        where workspace_id = ${workspaceId}`;
      expect(row).toEqual({ version: 4 });
    });
  });
});

describe("mini_app_installation", () => {
  const invalid = [
    ["status", { status: "archived" }, "mini_app_installation_status_ck"],
    ["audience", { audience: "everyone" }, "mini_app_installation_audience_ck"],
    ["activation policy", { activation_policy: "forced" }, "mini_app_installation_policy_ck"],
    [
      "granted permission",
      { granted_permissions: ["references.read", "admin"] },
      "mini_app_installation_permissions_ck",
    ],
  ] as const;

  test.each(invalid)("rejects an unknown %s", async (_field, overrides, constraint) => {
    await expectTenantViolation(
      (tx, workspaceId) => insertInstallation(tx, workspaceId, overrides),
      SQL_STATES.checkViolation,
      constraint,
    );
  });

  test("accepts an empty grant", async () => {
    await inTenant((tx, workspaceId) =>
      insertInstallation(tx, workspaceId, { granted_permissions: [] }),
    );
  });

  test("allows one installation per app per workspace", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertInstallation(tx, workspaceId);
      await insertInstallation(tx, workspaceId, { app: OTHER_APP });
      await withWorkspace(insertInstallation)(tx, crypto.randomUUID());
    });

    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertInstallation(tx, workspaceId);
        await insertInstallation(tx, workspaceId);
      },
      SQL_STATES.uniqueViolation,
      "mini_app_installation_ws_app_uq",
    );
  });
});

describe("mini_app_member_choice", () => {
  test("rejects an unknown choice", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const userId = await insertUser(tx);
        await insertInstallation(tx, workspaceId);
        await insertMemberChoice(tx, workspaceId, userId, { choice: "pinned" });
      },
      SQL_STATES.checkViolation,
      "mini_app_member_choice_ck",
    );
  });

  test("requires an installation of that app in that workspace", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const userId = await insertUser(tx);
        await withWorkspace(insertInstallation)(tx, crypto.randomUUID());
        await insertMemberChoice(tx, workspaceId, userId);
      },
      SQL_STATES.foreignKeyViolation,
      "mini_app_member_choice_installation_fk",
    );
  });

  test("requires a known user", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertInstallation(tx, workspaceId);
        await insertMemberChoice(tx, workspaceId, crypto.randomUUID());
      },
      SQL_STATES.foreignKeyViolation,
      "mini_app_member_choice_user_id_user_id_fk",
    );
  });

  test("allows one choice per member per app", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const userId = await insertUser(tx);
        await insertInstallation(tx, workspaceId);
        await insertMemberChoice(tx, workspaceId, userId);
        await insertMemberChoice(tx, workspaceId, userId);
      },
      SQL_STATES.uniqueViolation,
      "mini_app_member_choice_workspace_id_app_user_id_pk",
    );
  });

  test("is removed with its installation and with its user", async () => {
    await inTenant(async (tx, workspaceId) => {
      const keptUser = await insertUser(tx);
      const removedUser = await insertUser(tx);
      await insertInstallation(tx, workspaceId);
      await insertInstallation(tx, workspaceId, { app: OTHER_APP });
      await insertMemberChoice(tx, workspaceId, keptUser);
      await insertMemberChoice(tx, workspaceId, removedUser);
      await insertMemberChoice(tx, workspaceId, keptUser, { app: OTHER_APP });

      await tx`delete from "user" where id = ${removedUser}`;
      await tx`delete from ${tx(HOST_TABLES.installation)}
        where workspace_id = ${workspaceId} and app = ${FIXTURE_APP}`;

      const rows = await tx<{ app: string; user_id: string }[]>`
        select app, user_id from ${tx(HOST_TABLES.memberChoice)} where workspace_id = ${workspaceId}`;
      expect([...rows]).toEqual([{ app: OTHER_APP, user_id: keptUser }]);
    });
  });
});

describe("link", () => {
  test("defaults target_state to live", async () => {
    await inTenant(async (tx, workspaceId) => {
      const id = await insertLink(tx, workspaceId);
      const [row] = await tx<{ target_state: string }[]>`
        select target_state from ${tx(HOST_TABLES.link)} where id = ${id}`;
      expect(row).toEqual({ target_state: "live" satisfies TargetState });
    });
  });

  const invalid = [
    ["origin", { origin: "import" }, "link_origin_ck"],
    ["target state", { target_state: "archived" }, "link_target_state_ck"],
  ] as const;

  test.each(invalid)("rejects an unknown %s", async (_field, overrides, constraint) => {
    await expectTenantViolation(
      (tx, workspaceId) => insertLink(tx, workspaceId, overrides),
      SQL_STATES.checkViolation,
      constraint,
    );
  });

  test("rejects a link from a resource to itself, and only then", async () => {
    await inTenant((tx, workspaceId) =>
      insertLink(tx, workspaceId, { to_app: OTHER_APP, to_id: "granted-1" }),
    );

    await expectTenantViolation(
      (tx, workspaceId) => insertLink(tx, workspaceId, { to_id: "granted-1" }),
      SQL_STATES.checkViolation,
      "link_not_self_ck",
    );
  });

  test("allows one live link per pair, kind and origin", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertLink(tx, workspaceId);
        await insertLink(tx, workspaceId);
      },
      SQL_STATES.uniqueViolation,
      "link_live_uq",
    );
  });

  test("allows the same pair again under another origin, another workspace, or after a soft delete", async () => {
    await inTenant(async (tx, workspaceId) => {
      const first = await insertLink(tx, workspaceId);
      await insertLink(tx, workspaceId, { origin: "manual" });
      await withWorkspace(insertLink)(tx, crypto.randomUUID());
      await tx`update ${tx(HOST_TABLES.link)} set deleted_at = now() where id = ${first}`;
      await insertLink(tx, workspaceId);
    });
  });
});

describe("search_document", () => {
  test("rejects an unknown language", async () => {
    await expectTenantViolation(
      (tx, workspaceId) => insertSearchDocument(tx, workspaceId, { language: "japanese" }),
      SQL_STATES.checkViolation,
      "search_document_language_ck",
    );
  });

  test("allows one document per resource per workspace", async () => {
    await inTenant(async (tx, workspaceId) => {
      await insertSearchDocument(tx, workspaceId);
      await insertSearchDocument(tx, workspaceId, { resource_id: "granted-2" });
      await withWorkspace(insertSearchDocument)(tx, crypto.randomUUID());
    });

    await expectTenantViolation(
      async (tx, workspaceId) => {
        await insertSearchDocument(tx, workspaceId);
        await insertSearchDocument(tx, workspaceId);
      },
      SQL_STATES.uniqueViolation,
      "search_document_workspace_id_app_kind_resource_id_pk",
    );
  });
});
