import { describe, expect, mock, test } from "bun:test";
import { bindJob, createGrantView, type DeliveredEvent } from "@khizana/host-sdk";
import type { MiniAppAudience, WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import {
  type AnyJob,
  type AnySubscriber,
  createMemoryInstallations,
  installation,
  testApp,
} from "../../jobs/testing/job-harness";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext } from "../../shared/testing/call-context";
import { createMemoryMembership } from "../../workspaces/testing/memory-membership";
import { jobRole } from "./access";
import { createCallerApps } from "./caller-apps";
import { createHandlerUseCases, HANDLER_OUTCOMES } from "./handler-use-cases";
import type { HostPortBinder, Installation } from "./repositories";

const WS = "ws-a";
const OWNER = "u-owner";
const EVENT = "notes.changed";

const handle = mock(async () => {});
const remind: AnyJob = bindJob(
  { id: "remind", description: "Reminds.", input: z.object({ taskId: z.string() }) },
  handle,
);
const onChange: AnySubscriber = { event: EVENT, handle };
const tasks = testApp("tasks", { jobs: [remind], subscribers: [onChange] });

const event: DeliveredEvent = {
  id: "e-1",
  name: EVENT,
  app: "notes",
  occurredAt: "2026-09-28T10:00:00.000Z",
  subject: null,
  data: {},
};

function jobCtx(userId: string): CallContext {
  return buildCallContext({
    workspaceId: WS,
    actor: { kind: "job", id: `tasks:remind:${userId}`, userId, label: "tasks remind" },
    source: "job",
  });
}

function setup(
  role: WorkspaceRole,
  rows: readonly Installation[] = [installation(WS, "tasks", OWNER)],
) {
  const released = mock(() => {});
  const bound: CallContext[] = [];
  const binder: HostPortBinder = {
    bind: (input) => {
      bound.push(input.ctx);
      return {
        ports: {},
        permissions: createGrantView(input.granted),
        audit: { record: async () => {} },
        members: { isMember: async () => false },
        release: released,
      };
    },
  };
  const callerApps = createCallerApps({
    catalog: { list: () => [tasks], get: (app) => (app === "tasks" ? tasks : null) },
    membership: createMemoryMembership([{ workspaceId: WS, userId: OWNER, role }]),
    reads: {
      installations: createMemoryInstallations(rows).repository,
      choices: {
        find: async () => null,
        listForUser: async () => new Map(),
        upsert: async () => {},
        removeAllForApp: async () => 0,
      },
    },
  });
  return { handlers: createHandlerUseCases({ callerApps, binder }), released, bound, callerApps };
}

describe("jobRole", () => {
  test.each([
    ["owner", "all_members", "editor"],
    ["editor", "all_members", "editor"],
    ["viewer", "all_members", "viewer"],
    ["owner", "owners_only", "owner"],
    ["editor", "owners_only", "editor"],
  ] as const satisfies readonly (readonly [
    WorkspaceRole,
    MiniAppAudience,
    WorkspaceRole,
  ])[])("%s acting for an app shown to %s acts as %s", (role, audience, expected) => {
    expect(jobRole(role, audience)).toBe(expected);
  });
});

describe("role cap", () => {
  test("every port call of an owner's job for an every-member app sees the member as editor", async () => {
    const { handlers, bound, callerApps } = setup("owner");
    await handlers.invokeJob(jobCtx(OWNER), {
      app: "tasks",
      job: "remind",
      input: { taskId: "t" },
    });
    const [ctx] = bound;
    if (ctx === undefined) throw new Error("the job was never bound");
    expect((await callerApps.appAccess.forCaller(ctx)).role).toBe("editor");
    expect((await callerApps.load(ctx)).membership.role).toBe("editor");
  });
});

describe("invokeJob", () => {
  test("runs the job with parsed input and releases its ports afterwards", async () => {
    const { handlers, released } = setup("owner");
    const result = await handlers.invokeJob(jobCtx(OWNER), {
      app: "tasks",
      job: "remind",
      input: { taskId: "t-1" },
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.ran });
    expect(released).toHaveBeenCalledTimes(1);
  });

  test("ports are released when the job throws", async () => {
    const { handlers, released } = setup("owner");
    handle.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    const work = handlers.invokeJob(jobCtx(OWNER), {
      app: "tasks",
      job: "remind",
      input: { taskId: "t-1" },
    });
    await expect(work).rejects.toThrow("boom");
    expect(released).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["a member who left", "owner", "u-gone", "tasks", "remind", "member_left"],
    ["an app that is not installed", "owner", OWNER, "notes", "remind", "app_unavailable"],
    ["a viewer", "viewer", OWNER, "tasks", "remind", "role_too_low"],
    ["a job the app no longer has", "owner", OWNER, "tasks", "gone", "handler_missing"],
  ] as const)("%s is skipped", async (_case, role, userId, app, job, reason) => {
    const { handlers } = setup(role);
    const result = await handlers.invokeJob(jobCtx(userId), {
      app,
      job,
      input: { taskId: "t-1" },
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.skipped, reason });
  });

  test("a disabled installation is skipped", async () => {
    const { handlers } = setup("owner", [installation(WS, "tasks", OWNER, { status: "disabled" })]);
    const result = await handlers.invokeJob(jobCtx(OWNER), {
      app: "tasks",
      job: "remind",
      input: { taskId: "t-1" },
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.skipped, reason: "app_unavailable" });
  });

  test("input that fails the job's schema is rejected before the job runs", async () => {
    handle.mockClear();
    const { handlers } = setup("owner");
    const result = await handlers.invokeJob(jobCtx(OWNER), {
      app: "tasks",
      job: "remind",
      input: { taskId: 1 },
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.rejected, reason: "invalid_input" });
    expect(handle).not.toHaveBeenCalled();
  });
});

describe("deliverEvent", () => {
  test("delivers to the app's subscriber", async () => {
    const { handlers } = setup("editor");
    const result = await handlers.deliverEvent(jobCtx(OWNER), {
      app: "tasks",
      event,
      publisherAudience: "all_members",
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.ran });
  });

  test("a subscriber seen more widely than the publisher was is skipped, and never runs", async () => {
    handle.mockClear();
    const { handlers } = setup("owner");
    const result = await handlers.deliverEvent(jobCtx(OWNER), {
      app: "tasks",
      event,
      publisherAudience: "owners_only",
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.skipped, reason: "audience_wider" });
    expect(handle).not.toHaveBeenCalled();
  });

  test("a subscriber seen no more widely than the publisher receives its event", async () => {
    const ownersOnly = [installation(WS, "tasks", OWNER, { audience: "owners_only" })];
    const { handlers } = setup("owner", ownersOnly);
    const result = await handlers.deliverEvent(jobCtx(OWNER), {
      app: "tasks",
      event,
      publisherAudience: "owners_only",
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.ran });
  });

  test("an event the app does not handle is skipped", async () => {
    const { handlers } = setup("editor");
    const other = { ...event, name: "notes.other" };
    const result = await handlers.deliverEvent(jobCtx(OWNER), {
      app: "tasks",
      event: other,
      publisherAudience: "all_members",
    });
    expect(result).toEqual({ outcome: HANDLER_OUTCOMES.skipped, reason: "handler_missing" });
  });
});
