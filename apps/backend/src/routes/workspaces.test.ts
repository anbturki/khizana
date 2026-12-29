import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { auditEvents, database } from "@khizana/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { app } from "../index";
import { ORGANIZATION_ROLES } from "../lib/auth-organization";
import { MEMBER_AUDIT_ACTIONS, WORKSPACE_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { API_ORIGIN, testAddresses, watchOutbox } from "./testing/auth-flows";
import {
  join,
  membershipIn,
  personalOrganizationOf,
  type SignedInUser,
  signUp,
} from "./testing/organization-flows";

const outbox = watchOutbox();
const addresses = testAddresses("workspaces");
const [OWNER, EDITOR, VIEWER] = ORGANIZATION_ROLES;

const STATUS = {
  ok: 200,
  created: 201,
  noContent: 204,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
} as const;

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

interface Sent {
  readonly status: number;
  readonly body: unknown;
}

async function send(
  method: string,
  path: string,
  caller: SignedInUser,
  body?: unknown,
): Promise<Sent> {
  const headers = new Headers({ cookie: caller.cookie });
  if (body !== undefined) headers.set("content-type", "application/json");
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const request = new Request(`${API_ORIGIN}${path}`, { method, headers, body: payload });
  const response = await app.handle(request);
  const text = await response.text();
  return { status: response.status, body: text === "" ? null : JSON.parse(text) };
}

function workspacePath(workspaceId: string, rest = ""): string {
  return `/api/workspaces/${workspaceId}${rest}`;
}

const workspaceBody = z.object({ id: z.string(), name: z.string(), role: z.string() });
const memberBody = z.object({ id: z.string(), userId: z.string(), role: z.string() });
const errorBody = z.object({ code: z.string() });

function listOf<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), hasMore: z.boolean(), nextCursor: z.string().nullable() });
}

const activityBody = z.object({
  object: z.literal("list"),
  data: z.array(
    z.object({
      id: z.string(),
      at: z.string(),
      actor: z.object({ kind: z.string(), id: z.string(), label: z.string() }),
      action: z.string(),
      app: z.string(),
      target: z.object({ kind: z.string(), id: z.string() }).nullable(),
      result: z.string(),
    }),
  ),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});

function auditRowsIn(workspaceId: string) {
  return database.db.select().from(auditEvents).where(eq(auditEvents.scopeId, workspaceId));
}

async function auditCountIn(workspaceId: string): Promise<number> {
  return (await auditRowsIn(workspaceId)).length;
}

/** Runs `change` and returns the audit rows it added to the workspace. */
async function rowsAddedBy(workspaceId: string, change: () => Promise<unknown>) {
  const before = new Set((await auditRowsIn(workspaceId)).map((row) => row.id));
  await change();
  return (await auditRowsIn(workspaceId)).filter((row) => !before.has(row.id));
}

async function memberIdOf(workspaceId: string, person: SignedInUser): Promise<string> {
  const membership = await membershipIn(workspaceId, person.userId);
  if (membership === undefined) throw new Error(`${person.address} is not a member.`);
  return membership.id;
}

function newUser(): Promise<SignedInUser> {
  return signUp(outbox, addresses.next());
}

describe("workspaces over HTTP", () => {
  let owner: SignedInUser;
  let viewer: SignedInUser;
  let outsider: SignedInUser;
  let shared: string;
  let theirs: string;

  beforeAll(async () => {
    owner = await newUser();
    viewer = await newUser();
    outsider = await newUser();
    shared = await personalOrganizationOf(owner.userId);
    theirs = await personalOrganizationOf(outsider.userId);
    await join(outbox, owner, shared, viewer, VIEWER);
  });

  test("creating a workspace makes the caller its owner and writes one workspace.created row there", async () => {
    const creator = await newUser();

    const created = await send("POST", "/api/workspaces", creator, { name: "  Family  " });

    expect(created.status).toBe(STATUS.created);
    const workspace = workspaceBody.parse(created.body);
    expect(workspace).toMatchObject({ name: "Family", role: OWNER });
    const rows = await auditRowsIn(workspace.id);
    expect(rows.map((row) => row.action)).toEqual([WORKSPACE_AUDIT_ACTIONS.created]);
    expect(rows[0]).toMatchObject({
      actorId: creator.userId,
      targets: [{ kind: "workspace", id: workspace.id }],
      metadata: { result: "success" },
    });
  });

  test("lists the caller's own workspaces with their role, one page at a time", async () => {
    const member = await newUser();
    const personal = await personalOrganizationOf(member.userId);
    await join(outbox, owner, shared, member, EDITOR);

    const first = listOf(workspaceBody).parse(
      (await send("GET", "/api/workspaces?limit=1", member)).body,
    );
    expect(first.hasMore).toBe(true);
    const cursor = encodeURIComponent(first.nextCursor ?? "");
    const second = listOf(workspaceBody).parse(
      (await send("GET", `/api/workspaces?limit=1&cursor=${cursor}`, member)).body,
    );

    expect(second).toMatchObject({ hasMore: false, nextCursor: null });
    const listed = [...first.data, ...second.data].map(({ id, role }) => ({ id, role }));
    expect(listed).toEqual([
      { id: personal, role: OWNER },
      { id: shared, role: EDITOR },
    ]);
  });

  test("a member reads the workspace with their own role", async () => {
    const read = await send("GET", workspacePath(shared), viewer);

    expect(read.status).toBe(STATUS.ok);
    expect(workspaceBody.parse(read.body)).toMatchObject({ id: shared, role: VIEWER });
  });

  test("an outsider gets not found for the workspace, its members and its activity", async () => {
    for (const rest of ["", "/members", "/activity"]) {
      const read = await send("GET", workspacePath(shared, rest), outsider);
      expect(read.status).toBe(STATUS.notFound);
      expect(errorBody.parse(read.body).code).toBe("not_found");
    }
  });

  test("any member lists the members with their roles", async () => {
    const read = await send("GET", workspacePath(shared, "/members?limit=100"), viewer);

    expect(read.status).toBe(STATUS.ok);
    const members = listOf(memberBody).parse(read.body).data;
    const roles = new Map(members.map((member) => [member.userId, member.role]));
    expect(roles.get(owner.userId)).toBe(OWNER);
    expect(roles.get(viewer.userId)).toBe(VIEWER);
  });

  test("an owner invites by email: the invitee is mailed and one member.invited row is written", async () => {
    const invitee = addresses.next();
    let invited: Sent | undefined;

    const rows = await rowsAddedBy(shared, async () => {
      invited = await send("POST", workspacePath(shared, "/invitations"), owner, {
        email: invitee,
        role: VIEWER,
      });
    });

    expect(invited?.status).toBe(STATUS.created);
    const invitation = z.object({ id: z.string(), email: z.string(), role: z.string() });
    const body = invitation.parse(invited?.body);
    expect(body).toMatchObject({ email: invitee, role: VIEWER });
    expect(outbox.linkSentTo(invitee)).toContain(body.id);
    expect(rows.map((row) => [row.action, row.metadata.result])).toEqual([
      [MEMBER_AUDIT_ACTIONS.invited, "success"],
    ]);
    expect(rows[0]?.targets).toEqual([{ kind: "invitation", id: body.id }]);
  });

  test("an outsider inviting into the workspace gets not found and leaves no row", async () => {
    const before = await auditCountIn(shared);

    const refused = await send("POST", workspacePath(shared, "/invitations"), outsider, {
      email: addresses.next(),
      role: VIEWER,
    });

    expect(refused.status).toBe(STATUS.notFound);
    expect(await auditCountIn(shared)).toBe(before);
  });

  test("a viewer inviting is forbidden, and the refusal is one failure row", async () => {
    let refused: Sent | undefined;

    const rows = await rowsAddedBy(shared, async () => {
      refused = await send("POST", workspacePath(shared, "/invitations"), viewer, {
        email: addresses.next(),
        role: VIEWER,
      });
    });

    expect(refused?.status).toBe(STATUS.forbidden);
    expect(rows.map((row) => [row.action, row.metadata.result, row.metadata.reason])).toEqual([
      [MEMBER_AUDIT_ACTIONS.invited, "failure", "forbidden"],
    ]);
  });

  test("an owner changes a member's role, writing one member.role_changed row", async () => {
    const promoted = await newUser();
    await join(outbox, owner, shared, promoted, VIEWER);
    const memberId = await memberIdOf(shared, promoted);
    let changed: Sent | undefined;

    const rows = await rowsAddedBy(shared, async () => {
      changed = await send("PATCH", workspacePath(shared, `/members/${memberId}`), owner, {
        role: EDITOR,
      });
    });

    expect(changed?.status).toBe(STATUS.ok);
    expect(memberBody.parse(changed?.body)).toMatchObject({ id: memberId, role: EDITOR });
    expect((await membershipIn(shared, promoted.userId))?.role).toBe(EDITOR);
    expect(rows.map((row) => row.action)).toEqual([MEMBER_AUDIT_ACTIONS.roleChanged]);
    expect(rows[0]?.metadata.summary).toEqual({
      before: { role: VIEWER },
      after: { role: EDITOR },
    });
  });

  test("a member id from another workspace is not found in yours, and no row is written", async () => {
    const memberId = await memberIdOf(shared, viewer);
    const before = { shared: await auditCountIn(shared), theirs: await auditCountIn(theirs) };

    const viaTheirs = await send("PATCH", workspacePath(theirs, `/members/${memberId}`), outsider, {
      role: EDITOR,
    });
    const intoShared = await send(
      "DELETE",
      workspacePath(shared, `/members/${memberId}`),
      outsider,
    );

    expect([viaTheirs.status, intoShared.status]).toEqual([STATUS.notFound, STATUS.notFound]);
    expect((await membershipIn(shared, viewer.userId))?.role).toBe(VIEWER);
    expect({ shared: await auditCountIn(shared), theirs: await auditCountIn(theirs) }).toEqual(
      before,
    );
  });

  test("an owner removes a member, writing one member.removed row; the member loses access", async () => {
    const leaving = await newUser();
    await join(outbox, owner, shared, leaving, VIEWER);
    const memberId = await memberIdOf(shared, leaving);
    let removed: Sent | undefined;

    const rows = await rowsAddedBy(shared, async () => {
      removed = await send("DELETE", workspacePath(shared, `/members/${memberId}`), owner);
    });

    expect(removed?.status).toBe(STATUS.noContent);
    expect(rows.map((row) => row.action)).toEqual([MEMBER_AUDIT_ACTIONS.removed]);
    expect((await send("GET", workspacePath(shared), leaving)).status).toBe(STATUS.notFound);
  });

  test("a member leaves, writing one member.left row, and cannot read the workspace after", async () => {
    const leaving = await newUser();
    await join(outbox, owner, shared, leaving, EDITOR);
    let left: Sent | undefined;

    const rows = await rowsAddedBy(shared, async () => {
      left = await send("POST", workspacePath(shared, "/leave"), leaving);
    });

    expect(left?.status).toBe(STATUS.noContent);
    expect(rows.map((row) => [row.action, row.actorId])).toEqual([
      [MEMBER_AUDIT_ACTIONS.left, leaving.userId],
    ]);
    expect((await send("GET", workspacePath(shared), leaving)).status).toBe(STATUS.notFound);
  });

  test("the only owner cannot leave: conflict, recorded as one failure row", async () => {
    let refused: Sent | undefined;

    const rows = await rowsAddedBy(theirs, async () => {
      refused = await send("POST", workspacePath(theirs, "/leave"), outsider);
    });

    expect(refused?.status).toBe(STATUS.conflict);
    expect(rows.map((row) => [row.action, row.metadata.result])).toEqual([
      [MEMBER_AUDIT_ACTIONS.left, "failure"],
    ]);
    expect(await membershipIn(theirs, outsider.userId)).toBeDefined();
  });

  test("a viewer pages through the activity feed, newest first, until it runs out", async () => {
    const seen: z.infer<typeof activityBody>["data"] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor === null ? "" : `&cursor=${encodeURIComponent(cursor)}`;
      const read = await send("GET", workspacePath(shared, `/activity?limit=2${query}`), viewer);
      expect(read.status).toBe(STATUS.ok);
      const page = activityBody.parse(read.body);
      expect(page.data.length).toBeLessThanOrEqual(2);
      expect(page.hasMore).toBe(page.nextCursor !== null);
      seen.push(...page.data);
      cursor = page.nextCursor;
    } while (cursor !== null);

    const rows = await auditRowsIn(shared);
    expect(new Set(seen.map((item) => item.id))).toEqual(new Set(rows.map((row) => row.id)));
    expect(seen).toHaveLength(rows.length);
    const times = seen.map((item) => Date.parse(item.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    const invited = seen.find(
      (item) => item.action === MEMBER_AUDIT_ACTIONS.invited && item.result === "success",
    );
    expect(invited).toMatchObject({
      actor: { kind: "user", id: owner.userId, label: expect.any(String) },
      app: "platform",
      result: "success",
      target: { kind: "invitation" },
    });
  });
});
