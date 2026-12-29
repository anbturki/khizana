import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { database, member, organization, user } from "@khizana/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { WIDGET_ERROR_CODES, WIDGET_LIMITS } from "@khizana/shared/host";
import { eq, inArray } from "drizzle-orm";
import type { AuditPort } from "../../audit/core/audit-port";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createDrizzleUnitOfWork } from "../../shared/unit-of-work";
import { createMemoryMembership } from "../../workspaces/testing/memory-membership";
import type { WidgetRepository } from "../application/widget-store";
import { createWidgetUseCases } from "../application/widget-use-cases";
import { createFakeWidgetSources } from "../testing/fake-widget-sources";
import { createDrizzleWidgets } from "./drizzle-widgets";

// Two real connections race for the last free place on one home. The rows are committed, so this
// test cleans up after itself instead of rolling back.
const workspaceId = crypto.randomUUID();
const memberId = crypto.randomUUID();
const newcomerId = crypto.randomUUID();
const READ_PAUSE_MS = 50;
const NO_AUDIT: AuditPort = { append: async () => {} };

/** Holds every transaction open between reading the layout and writing it. */
function slowReader(exec: HostDbExecutor): WidgetRepository {
  const base = createDrizzleWidgets(exec);
  return {
    ...base,
    async listLayout(...args) {
      const layout = await base.listLayout(...args);
      await new Promise((resolve) => setTimeout(resolve, READ_PAUSE_MS));
      return layout;
    },
  };
}

beforeAll(async () => {
  const db = database.db;
  await db.insert(organization).values({
    id: workspaceId,
    name: "lock probe",
    slug: `ws-${workspaceId}`,
    createdAt: new Date(),
  });
  for (const id of [memberId, newcomerId]) {
    await db.insert(user).values({ id, name: "lock probe", email: `${id}@example.test` });
    await db.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: workspaceId,
      userId: id,
      role: "member",
      createdAt: new Date(),
    });
  }
  const almostFull = Array.from({ length: WIDGET_LIMITS.perMember - 1 }, (_, position) => ({
    id: crypto.randomUUID(),
    workspaceId,
    memberId,
    kind: "page" as const,
    app: "platform",
    widgetKey: null,
    ref: crypto.randomUUID(),
    size: "m" as const,
    position,
  }));
  await createDrizzleWidgets(db).insertWidgets(almostFull);
});

afterAll(async () => {
  await database.db.delete(organization).where(eq(organization.id, workspaceId));
  await database.db.delete(user).where(inArray(user.id, [memberId, newcomerId]));
});

function useCases(audit: AuditPort) {
  const db = database.db;
  return createWidgetUseCases({
    membership: createMemoryMembership([
      { workspaceId, userId: memberId, role: "editor" },
      { workspaceId, userId: newcomerId, role: "editor" },
    ]),
    widgets: createDrizzleWidgets(db),
    uow: createDrizzleUnitOfWork(db, (exec) => ({ widgets: slowReader(exec), audit })),
    sources: createFakeWidgetSources(),
    failureSink: NO_AUDIT,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    logger: createLogger({ name: "widget-lock-test", level: "silent" }),
  });
}

describe("two parallel adds on separate connections", () => {
  test("at one place below the cap, one add wins and the other is refused", async () => {
    const db = database.db;
    const widgets = useCases(NO_AUDIT);
    const ctx = buildCallContext({ workspaceId, actor: userActor(memberId) });
    const results = await Promise.allSettled([
      widgets.addHomeWidgets(ctx, [{ source: { kind: "host_card", card: "greeting" } }]),
      widgets.addHomeWidgets(ctx, [{ source: { kind: "host_card", card: "search" } }]),
    ]);
    const refused = results.filter((result) => result.status === "rejected");
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ reason: { code: WIDGET_ERROR_CODES.limitReached } });
    const layout = await createDrizzleWidgets(db).listLayout(workspaceId, memberId);
    expect(layout).toHaveLength(WIDGET_LIMITS.perMember);
  });
});

describe("two parallel first reads on separate connections", () => {
  test("the new home gets exactly one default, recorded once", async () => {
    const recorded: string[] = [];
    const widgets = useCases({
      async append(event) {
        recorded.push(event.action);
      },
    });
    const ctx = buildCallContext({ workspaceId, actor: userActor(newcomerId) });
    const [first, second] = await Promise.all([
      widgets.listHomeWidgets(ctx),
      widgets.listHomeWidgets(ctx),
    ]);
    const layout = await createDrizzleWidgets(database.db).listLayout(workspaceId, newcomerId);
    expect(layout.map((row) => [row.widgetKey, row.size, row.position])).toEqual([
      ["app_launcher", "l", 0],
    ]);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(recorded).toEqual(["home.initialized"]);
  });
});
