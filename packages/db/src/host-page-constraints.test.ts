import { afterAll, describe, test } from "bun:test";
import type { TransactionSql } from "postgres";
import { constraintProbe } from "./testing/constraint-probe";
import { connectAsOwner, SQL_STATES } from "./testing/database";
import { insertWorkspace } from "./testing/fixtures";
import {
  insertPage,
  insertSpace,
  insertSpacePin,
  type SeededSpace,
} from "./testing/host-page-rows";

const sql = connectAsOwner();
const { inTenant, expectTenantViolation } = constraintProbe(sql);

afterAll(async () => {
  await sql.end();
});

async function spaceElsewhere(tx: TransactionSql): Promise<SeededSpace> {
  const workspaceId = crypto.randomUUID();
  await insertWorkspace(tx, workspaceId);
  return insertSpace(tx, workspaceId);
}

function child(spaceId: string, parentId: string | null, overrides = {}) {
  return { id: crypto.randomUUID(), space_id: spaceId, parent_id: parentId, ...overrides };
}

describe("page", () => {
  test("nests under a parent of the same workspace", async () => {
    await inTenant(async (tx, workspaceId) => {
      const { spaceId, rootId } = await insertSpace(tx, workspaceId);
      await insertPage(tx, workspaceId, child(spaceId, rootId));
    });
  });

  test("refuses a parent from another workspace", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const theirs = await spaceElsewhere(tx);
        const { spaceId } = await insertSpace(tx, workspaceId);
        await insertPage(tx, workspaceId, child(spaceId, theirs.rootId));
      },
      SQL_STATES.foreignKeyViolation,
      "page_parent_fk",
    );
  });

  test("refuses a space from another workspace", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const theirs = await spaceElsewhere(tx);
        const ours = await insertSpace(tx, workspaceId);
        await insertPage(tx, workspaceId, child(theirs.spaceId, ours.rootId));
      },
      SQL_STATES.foreignKeyViolation,
      "page_space_fk",
    );
  });

  test("allows one root page per space", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const { spaceId } = await insertSpace(tx, workspaceId);
        await insertPage(tx, workspaceId, child(spaceId, null));
      },
      SQL_STATES.uniqueViolation,
      "page_space_root_uq",
    );
  });

  test.each([
    ["a doc version below 1", { doc_version: 0 }, "page_doc_version_ck"],
    ["a negative position", { position: -1 }, "page_position_ck"],
  ] as const)("refuses %s", async (_name, overrides, constraint) => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const { spaceId, rootId } = await insertSpace(tx, workspaceId);
        await insertPage(tx, workspaceId, child(spaceId, rootId, overrides));
      },
      SQL_STATES.checkViolation,
      constraint,
    );
  });
});

describe("space", () => {
  test("refuses an accent outside the tone set", async () => {
    await expectTenantViolation(
      (tx, workspaceId) => insertSpace(tx, workspaceId, { accent: "#ff0000" }),
      SQL_STATES.checkViolation,
      "space_accent_ck",
    );
  });

  test("a pin names a space of its own workspace", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const theirs = await spaceElsewhere(tx);
        await insertSpacePin(tx, workspaceId, { space_id: theirs.spaceId });
      },
      SQL_STATES.foreignKeyViolation,
      "space_pin_space_fk",
    );
  });
});
