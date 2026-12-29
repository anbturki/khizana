import { describe, expect, test } from "bun:test";
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import { APP_RECORD_ERROR_CODES, APP_RECORD_LIMITS } from "@khizana/shared/host";
import { RECORD_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { APP, createRecordHarness } from "../testing/record-harness";

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

const put = (scope: "member" | "workspace" = "member", id = "r1", data: unknown = { n: 1 }) => ({
  scope,
  collection: "attempts",
  id,
  data: JSON.parse(JSON.stringify(data)),
});

describe("record use cases", () => {
  test("a member record is that member's own; a workspace record is shared", async () => {
    const h = createRecordHarness();
    await h.useCases.put(h.ctx(), APP, put("member"));
    await h.useCases.put(h.ctx(), APP, put("workspace", "shared"));
    expect(await h.useCases.get(h.ctx("user-bob"), APP, "member", "attempts", "r1")).toBeNull();
    expect(
      await h.useCases.get(h.ctx("user-alice"), APP, "member", "attempts", "r1"),
    ).not.toBeNull();
    expect(
      await h.useCases.get(h.ctx("user-bob"), APP, "workspace", "attempts", "shared"),
    ).not.toBeNull();
  });

  test("a write audits the target and the version, never the data", async () => {
    const h = createRecordHarness();
    await h.useCases.put(h.ctx(), APP, put("member", "r1", { typed: "private words" }));
    const [event] = h.audit.events;
    expect(event?.action).toBe(RECORD_AUDIT_ACTIONS.written);
    expect(JSON.stringify(event)).not.toContain("private words");
  });

  test("an unchanged delete writes no audit row", async () => {
    const h = createRecordHarness();
    expect(await h.useCases.remove(h.ctx(), APP, "member", "attempts", "none")).toBe(false);
    expect(h.audit.events).toHaveLength(0);
    await h.useCases.put(h.ctx(), APP, put());
    expect(await h.useCases.remove(h.ctx(), APP, "member", "attempts", "r1")).toBe(true);
    expect(h.audit.events.at(-1)?.action).toBe(RECORD_AUDIT_ACTIONS.deleted);
  });

  test("a stale expected version is a conflict and changes nothing", async () => {
    const h = createRecordHarness();
    await h.useCases.put(h.ctx(), APP, put());
    const error = await rejection(h.useCases.put(h.ctx(), APP, { ...put(), expectedVersion: 7 }));
    expect(error).toBeInstanceOf(ConflictError);
    expect(error.code).toBe(APP_RECORD_ERROR_CODES.versionConflict);
    expect((await h.useCases.get(h.ctx(), APP, "member", "attempts", "r1"))?.version).toBe(1);
  });

  test("list pages by id and reports the next cursor", async () => {
    const h = createRecordHarness();
    for (const id of ["a", "b", "c"]) await h.useCases.put(h.ctx(), APP, put("member", id));
    const first = await h.useCases.list(h.ctx(), APP, "member", "attempts", { limit: 2 });
    expect(first.records.map((r) => r.id)).toEqual(["a", "b"]);
    expect(first.next).toBe("b");
    const second = await h.useCases.list(h.ctx(), APP, "member", "attempts", {
      after: first.next ?? "",
    });
    expect(second.records.map((r) => r.id)).toEqual(["c"]);
    expect(second.next).toBeNull();
  });

  test("bad names, oversize data, an unreachable app and a member-less actor are refused", async () => {
    const h = createRecordHarness();
    expect(await rejection(h.useCases.put(h.ctx(), APP, put("member", "bad id")))).toBeInstanceOf(
      UnprocessableError,
    );
    const big = await rejection(
      h.useCases.put(
        h.ctx(),
        APP,
        put("member", "r1", { text: "x".repeat(APP_RECORD_LIMITS.maxBytes) }),
      ),
    );
    expect(big.code).toBe(APP_RECORD_ERROR_CODES.tooLarge);
    expect(
      await rejection(createRecordHarness([]).useCases.put(h.ctx(), APP, put())),
    ).toBeInstanceOf(NotFoundError);
    const agent = h.ctx("agent", {
      actor: { kind: "mcp_client", id: "t", userId: null, label: "agent" },
    });
    expect(await rejection(h.useCases.put(agent, APP, put("member")))).toBeInstanceOf(
      UnauthenticatedError,
    );
    await h.useCases.put(agent, APP, put("workspace", "w"));
  });

  test("an app at its record quota can replace records but not add one", async () => {
    const h = createRecordHarness();
    const AT = new Date("2026-11-08T10:00:00.000Z");
    const ctx = h.ctx();
    const base = {
      workspaceId: ctx.workspaceId,
      app: APP,
      collection: "bulk",
      scope: "workspace" as const,
      ownerId: "",
    };
    for (let n = 0; n < APP_RECORD_LIMITS.maxPerApp; n += 1) {
      await h.records.write({ ...base, id: `r${n}` }, {}, undefined, AT);
    }
    const added = await rejection(
      h.useCases.put(ctx, APP, { ...put("workspace", "extra"), collection: "bulk" }),
    );
    expect(added).toBeInstanceOf(UnprocessableError);
    expect(added.code).toBe(APP_RECORD_ERROR_CODES.quotaExceeded);
    const replaced = await h.useCases.put(ctx, APP, {
      ...put("workspace", "r0"),
      collection: "bulk",
    });
    expect(replaced.version).toBe(2);
  });
});
