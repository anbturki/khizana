import { describe, expect, mock, test } from "bun:test";
import { ForbiddenError } from "@anbase/errors";
import { HOST_LIMITS, type WorkspaceRole } from "@khizana/shared/host";
import { toJobRunItem } from "../../../jobs/core/job-run-labels";
import type { JobUseCases, ScheduleListing } from "../../../jobs/core/use-case-types";
import { INTERNAL_RUNS, leakedNames } from "../../../jobs/testing/job-run-fixtures";
import { MCP_CALL_OUTCOMES } from "../../core/server-port";
import { errorMessageOf, outputOf, toolGateway } from "../../testing/tool-gateway";
import { createJobTools, JOB_TOOL_NAMES } from "./job-tools";

const limits = HOST_LIMITS;
const OWNERS_ONLY = "Only workspace owners can see job runs.";

const schedule: ScheduleListing = {
  id: "s-1",
  app: "fixture",
  job: "remind",
  key: "remind:task-1",
  runAt: "2026-09-29T09:00:00.000Z",
  status: "active",
  kind: "once",
  cron: null,
};

function fakeJobs() {
  return {
    listSchedules: mock<JobUseCases["listSchedules"]>(async () => ({
      items: [schedule],
      hasMore: false,
      nextCursor: null,
    })),
    listJobRuns: mock<JobUseCases["listJobRuns"]>(async () => ({
      items: [...INTERNAL_RUNS],
      hasMore: true,
      nextCursor: "cursor-2",
    })),
  } satisfies Pick<JobUseCases, "listSchedules" | "listJobRuns">;
}

function gatewayFor(jobs = fakeJobs(), role: WorkspaceRole = "owner") {
  return toolGateway(createJobTools({ jobs, limits }), { role });
}

describe("platform_list_schedules", () => {
  test("an owner sees both read tools", async () => {
    const listed = await gatewayFor().listed();
    expect(listed.map((tool) => tool.name).sort()).toEqual(Object.values(JOB_TOOL_NAMES).sort());
    expect(listed.every((tool) => tool.annotations.readOnlyHint)).toBe(true);
  });

  test("an editor or a viewer sees the schedules, never the owners-only runs", async () => {
    for (const role of ["editor", "viewer"] as const) {
      const jobs = fakeJobs();
      const gateway = gatewayFor(jobs, role);
      const names = (await gateway.listed()).map((tool) => tool.name);
      expect(names).toEqual([JOB_TOOL_NAMES.listSchedules]);
      const outcome = await gateway.call(JOB_TOOL_NAMES.listRuns, {});
      expect(outcome.kind).toBe(MCP_CALL_OUTCOMES.unknownTool);
      expect(jobs.listJobRuns).not.toHaveBeenCalled();
    }
  });

  test("passes the app filter and returns the page", async () => {
    const jobs = fakeJobs();
    const output = outputOf(
      await gatewayFor(jobs).call(JOB_TOOL_NAMES.listSchedules, { app: "fixture", limit: 10 }),
    );
    expect(jobs.listSchedules.mock.calls[0]?.[1]).toEqual({ app: "fixture", limit: 10 });
    expect(output).toEqual({ items: [schedule], hasMore: false, nextCursor: null });
  });

  test("a page larger than the maximum is refused", async () => {
    const jobs = fakeJobs();
    const limit = limits.schedulesMaxPageSize + 1;
    const message = errorMessageOf(
      await gatewayFor(jobs).call(JOB_TOOL_NAMES.listSchedules, { limit }),
    );
    expect(message).toContain("limit");
    expect(jobs.listSchedules).not.toHaveBeenCalled();
  });
});

describe("platform_list_job_runs", () => {
  test("returns runs in product words, dates as ISO strings, and the next cursor", async () => {
    const jobs = fakeJobs();
    const output = outputOf(
      await gatewayFor(jobs).call(JOB_TOOL_NAMES.listRuns, { status: "failed" }),
    );
    expect(jobs.listJobRuns.mock.calls[0]?.[1]).toEqual({ status: "failed" });
    const items = INTERNAL_RUNS.map(toJobRunItem).map((item) => ({
      ...item,
      dueAt: item.dueAt.toISOString(),
      finishedAt: item.finishedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    }));
    expect(output).toEqual({ items, hasMore: true, nextCursor: "cursor-2" });
  });

  test("no internal handler, trigger or code name reaches the agent", async () => {
    const output = outputOf(await gatewayFor().call(JOB_TOOL_NAMES.listRuns, {}));
    expect(leakedNames(output)).toEqual([]);
  });

  test("the use case's owners-only refusal reaches the caller as it is", async () => {
    const jobs = fakeJobs();
    jobs.listJobRuns.mockImplementation(async () => {
      throw new ForbiddenError(OWNERS_ONLY);
    });
    const message = errorMessageOf(await gatewayFor(jobs).call(JOB_TOOL_NAMES.listRuns, {}));
    expect(message).toBe(OWNERS_ONLY);
  });

  test("an unknown status is refused", async () => {
    const jobs = fakeJobs();
    const message = errorMessageOf(
      await gatewayFor(jobs).call(JOB_TOOL_NAMES.listRuns, { status: "exploded" }),
    );
    expect(message).toContain("status");
    expect(jobs.listJobRuns).not.toHaveBeenCalled();
  });
});
