import { describe, expect, test } from "bun:test";
import { createKeysetCursorCodec } from "@anbase/db";
import { database } from "@khizana/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { auditEvents } from "@khizana/db/schemas";
import { PLATFORM_APP } from "@khizana/shared/host";
import { eq } from "drizzle-orm";
import { userActor } from "../../shared/testing/call-context";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { workspaces } from "../../shared/testing/workspaces";
import type { AuditEvent, AuditRecord } from "../core/audit-port";
import { createPostgresAuditLog } from "./postgres-audit";

const CURSOR_KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
const log = createPostgresAuditLog({
  cursors: createKeysetCursorCodec(CURSOR_KEY),
  maxPageSize: 100,
});

function event(workspaceId: string, index: number): AuditEvent {
  return {
    workspaceId,
    actor: userActor(`user-${index}`),
    action: "miniapp.installed",
    app: PLATFORM_APP,
    target: { kind: "mini_app_installation", id: `app-${index}` },
    result: index % 2 === 0 ? "success" : "failure",
    reason: index % 2 === 0 ? null : "forbidden",
    source: "web",
    requestId: `req-${index}`,
    occurredAt: new Date(Date.UTC(2026, 8, 27, 10, 0, index)),
    summary: { after: { index } },
  };
}

async function readAll(exec: HostDbExecutor, workspaceId: string, limit: number) {
  const feed = log.feed(exec);
  const pages: AuditRecord[][] = [];
  let cursor: string | undefined;
  do {
    const page = await feed.list({ workspaceId, cursor, limit });
    pages.push(page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return pages;
}

describe("postgres audit log", () => {
  test("pages one workspace's events newest first and never another workspace's", async () => {
    const ws = workspaces();
    await inRolledBackTransaction(async (exec) => {
      const sink = log.sink(exec);
      for (const index of [1, 2, 3, 4, 5]) await sink.append(event(ws.a, index));
      await sink.append(event(ws.b, 6));

      const pages = await readAll(exec, ws.a, 2);

      expect(pages.map((page) => page.length)).toEqual([2, 2, 1]);
      const ids = pages.flat().map((record) => record.target?.id);
      expect(ids).toEqual(["app-5", "app-4", "app-3", "app-2", "app-1"]);
    });
  });

  test("reads back what a member may see: actor label, app, target and result", async () => {
    const ws = workspaces();
    await inRolledBackTransaction(async (exec) => {
      await log.sink(exec).append(event(ws.a, 3));

      const [record] = (await log.feed(exec).list({ workspaceId: ws.a, limit: 10 })).items;

      expect(record).toEqual({
        id: expect.any(String),
        occurredAt: new Date(Date.UTC(2026, 8, 27, 10, 0, 3)),
        actor: { kind: "user", id: "user-3", label: "User user-3" },
        action: "miniapp.installed",
        app: PLATFORM_APP,
        target: { kind: "mini_app_installation", id: "app-3" },
        result: "failure",
        source: "web",
        agent: null,
      });
    });
  });

  test("keeps the reason, summary, source and request id in the row for owners", async () => {
    const ws = workspaces();
    await inRolledBackTransaction(async (exec) => {
      await log.sink(exec).append(event(ws.a, 1));

      const [row] = await exec.select().from(auditEvents).where(eq(auditEvents.scopeId, ws.a));

      expect(row).toMatchObject({
        surface: "web",
        requestId: "req-1",
        actorKind: "user",
        metadata: { reason: "forbidden", summary: { after: { index: 1 } }, actorUserId: "user-1" },
      });
    });
  });

  test("a row appended in a transaction that rolls back is gone with it", async () => {
    const ws = workspaces();
    await inRolledBackTransaction(async (exec) => {
      await log.sink(exec).append(event(ws.a, 1));
    });

    const rows = await database.db.select().from(auditEvents).where(eq(auditEvents.scopeId, ws.a));
    expect(rows).toEqual([]);
  });
});
