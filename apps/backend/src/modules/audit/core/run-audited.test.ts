import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnauthenticatedError } from "@anbase/errors";
import { PermissionNotGrantedError } from "@khizana/host-sdk";
import { PLATFORM_APP } from "@khizana/shared/host";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import { createMemoryAuditLog } from "../testing/memory-audit";
import { MINI_APP_AUDIT_ACTIONS } from "./audit-actions";
import type { AuditEvent } from "./audit-port";
import {
  type AuditedOutcome,
  type AuditedScope,
  changed,
  runAudited,
  unchanged,
} from "./run-audited";

const NOW = new Date("2026-09-24T10:00:00.000Z");
const ctx = buildCallContext({ workspaceId: "ws-1", requestId: "req-42", source: "mcp" });
const TARGET = { kind: "installation", id: "fixture" };

function setup() {
  const log = createMemoryAuditLog();
  const uow = createMemoryUnitOfWork<AuditedScope>((tx) => ({ audit: log.inTransaction(tx) }));
  const deps = { uow, failureSink: log.sink, clock: () => NOW };
  const run = <T>(outcome: (scope: AuditedScope) => Promise<AuditedOutcome<T>>) =>
    runAudited(deps, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.installed,
      app: PLATFORM_APP,
      target: TARGET,
      run: outcome,
    });
  return { log, uow, run };
}

describe("runAudited", () => {
  test("a mutation writes one success event with the call's source and request id", async () => {
    const { log, uow, run } = setup();
    const value = await run(async () =>
      changed("done", { summary: { after: { audience: "all_members" } } }),
    );

    expect(value).toBe("done");
    expect(uow.committed).toBe(1);
    expect(log.events).toEqual([
      {
        workspaceId: "ws-1",
        actor: ctx.actor,
        action: MINI_APP_AUDIT_ACTIONS.installed,
        app: PLATFORM_APP,
        target: TARGET,
        result: "success",
        reason: null,
        source: "mcp",
        requestId: "req-42",
        occurredAt: NOW,
        summary: { after: { audience: "all_members" } },
      },
    ]);
  });

  test("each mutation writes its own event", async () => {
    const { log, run } = setup();
    await run(async () => changed(1));
    await run(async () => changed(2));
    await run(async () => changed(3));
    expect(log.events).toHaveLength(3);
  });

  test("a no-op writes nothing", async () => {
    const { log, uow, run } = setup();
    expect(await run(async () => unchanged("same"))).toBe("same");
    expect(log.events).toEqual([]);
    expect(uow.committed).toBe(1);
  });

  test("a change may name a target that exists only after it", async () => {
    const { log, run } = setup();
    await run(async () => changed(null, { target: { kind: "link", id: "lnk_1" } }));
    expect(log.events[0]?.target).toEqual({ kind: "link", id: "lnk_1" });
  });

  test("a change that creates its workspace scopes the row to it; its failure stays unscoped", async () => {
    const log = createMemoryAuditLog();
    const uow = createMemoryUnitOfWork<AuditedScope>((tx) => ({ audit: log.inTransaction(tx) }));
    const deps = { uow, failureSink: log.sink, clock: () => NOW };
    const creating = { ...ctx, workspaceId: null };
    const work = { action: MINI_APP_AUDIT_ACTIONS.installed, app: PLATFORM_APP, target: TARGET };

    await runAudited(deps, creating, {
      ...work,
      run: async () => changed(1, { workspaceId: "ws-new" }),
    });
    const attempt = runAudited(deps, creating, {
      ...work,
      run: async () => {
        throw new ConflictError();
      },
    });

    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    expect(log.events.map((event) => event.workspaceId)).toEqual(["ws-new", null]);
  });

  test("an expected failure rolls back the success row and writes one failure row", async () => {
    const { log, uow, run } = setup();
    const attempt = run(async (scope: AuditedScope) => {
      await scope.audit.append(successShape());
      throw new ConflictError();
    });

    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    expect(uow.rolledBack).toBe(1);
    expect(log.events).toHaveLength(1);
    expect(log.events[0]).toMatchObject({
      result: "failure",
      reason: "conflict",
      target: TARGET,
      summary: {},
    });
  });

  test("a failure row carries a host error code as the reason", async () => {
    const { log, run } = setup();
    const attempt = run(async () => {
      throw new PermissionNotGrantedError("search.write");
    });
    await expect(attempt).rejects.toBeInstanceOf(PermissionNotGrantedError);
    expect(log.events.map((event) => event.reason)).toEqual(["miniapp.permission_not_granted"]);
  });

  const unaudited = [
    { name: "not found", error: () => new NotFoundError() },
    { name: "unauthenticated", error: () => new UnauthenticatedError() },
    { name: "an unexpected error", error: () => new Error("driver exploded") },
  ];

  test.each(unaudited)("$name writes no row and is rethrown", async ({ error }) => {
    const { log, run } = setup();
    const thrown = error();
    const attempt = run(async () => {
      throw thrown;
    });
    await expect(attempt).rejects.toBe(thrown);
    expect(log.events).toEqual([]);
  });

  test("the success row goes through the unit of work and the failure sink stays empty", async () => {
    const transactional = createMemoryAuditLog();
    const failures = createMemoryAuditLog();
    const uow = createMemoryUnitOfWork<AuditedScope>((tx) => ({
      audit: transactional.inTransaction(tx),
    }));
    await runAudited({ uow, failureSink: failures.sink, clock: () => NOW }, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.enabled,
      app: PLATFORM_APP,
      target: TARGET,
      run: async () => changed(true),
    });
    expect(transactional.events.map((event) => event.action)).toEqual([
      MINI_APP_AUDIT_ACTIONS.enabled,
    ]);
    expect(failures.events).toEqual([]);
  });
});

function successShape(): AuditEvent {
  return {
    workspaceId: "ws-1",
    actor: ctx.actor,
    action: MINI_APP_AUDIT_ACTIONS.installed,
    app: PLATFORM_APP,
    target: TARGET,
    result: "success",
    reason: null,
    source: ctx.source,
    requestId: ctx.requestId,
    occurredAt: NOW,
    summary: {},
  };
}
