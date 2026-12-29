import { afterAll, describe, test } from "bun:test";
import { constraintProbe } from "./testing/constraint-probe";
import { connectAsOwner, insertUser, SQL_STATES } from "./testing/database";
import { insertWorkspace } from "./testing/fixtures";
import { insertHomeLayout, insertHomeWidget } from "./testing/host-widget-rows";

const sql = connectAsOwner();
const { inTenant, expectTenantViolation } = constraintProbe(sql);

afterAll(async () => {
  await sql.end();
});

describe("home_widget", () => {
  test("accepts a valid row", async () => {
    await inTenant((tx, workspaceId) => insertHomeWidget(tx, workspaceId));
  });

  test.each([
    ["a kind outside the set", { kind: "iframe" }, "home_widget_kind_ck"],
    ["a size outside the set", { size: "xl" }, "home_widget_size_ck"],
    ["a negative position", { position: -1 }, "home_widget_position_ck"],
  ] as const)("refuses %s", async (_name, overrides, constraint) => {
    await expectTenantViolation(
      (tx, workspaceId) => insertHomeWidget(tx, workspaceId, overrides),
      SQL_STATES.checkViolation,
      constraint,
    );
  });
});

describe("home_layout", () => {
  test("one member is marked once per workspace, and separately in another", async () => {
    await inTenant(async (tx, workspaceId) => {
      const memberId = await insertUser(tx);
      const otherWorkspace = crypto.randomUUID();
      await insertWorkspace(tx, otherWorkspace);
      await insertHomeLayout(tx, workspaceId, { member_id: memberId });
      await insertHomeLayout(tx, otherWorkspace, { member_id: memberId });
    });
  });

  test("refuses a second mark for the same member in the same workspace", async () => {
    await expectTenantViolation(
      async (tx, workspaceId) => {
        const memberId = await insertUser(tx);
        await insertHomeLayout(tx, workspaceId, { member_id: memberId });
        await insertHomeLayout(tx, workspaceId, { member_id: memberId });
      },
      SQL_STATES.uniqueViolation,
      "home_layout_workspace_id_member_id_pk",
    );
  });

  test("refuses a member who is not a user", async () => {
    await expectTenantViolation(
      (tx, workspaceId) => insertHomeLayout(tx, workspaceId, { member_id: crypto.randomUUID() }),
      SQL_STATES.foreignKeyViolation,
      "home_layout_member_id_user_id_fk",
    );
  });
});
