import { describe, expect, mock, test } from "bun:test";
import { errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { ForbiddenError } from "@anbase/errors";
import { HOST_LIMITS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { userActor } from "../../../shared/testing/call-context";
import { toJobRunItem } from "../../core/job-run-labels";
import type { JobUseCases, ScheduleListing } from "../../core/use-case-types";
import { logger } from "../../testing/job-harness";
import { INTERNAL_RUNS, leakedNames } from "../../testing/job-run-fixtures";
import { jobRoutes } from "./job-routes";

const USER_HEADER = "x-test-user";
const listEnvelope = z.object({ data: z.array(z.unknown()) });
const WS = "ws-a";
const DUE = new Date("2026-09-28T10:00:00.000Z");

const listing: ScheduleListing = {
  id: "s-1",
  app: "notes",
  job: "remind",
  key: "remind:t-1",
  runAt: DUE.toISOString(),
  status: "active",
  kind: "once",
  cron: null,
};

function setup() {
  const jobs = {
    listSchedules: mock<JobUseCases["listSchedules"]>(async () => ({
      items: [listing],
      hasMore: true,
      nextCursor: "next",
    })),
    listJobRuns: mock<JobUseCases["listJobRuns"]>(async () => ({
      items: [...INTERNAL_RUNS],
      hasMore: false,
      nextCursor: null,
    })),
  };
  const app = new Elysia()
    .use(requestIdPlugin)
    .use(errorPlugin(logger))
    .use(
      jobRoutes({
        jobs,
        caller: {
          source: "web",
          resolveActor: async (request) => {
            const userId = request.headers.get(USER_HEADER);
            return userId === null ? null : userActor(userId);
          },
        },
      }),
    );
  async function get(path: string, as?: string) {
    const headers = new Headers();
    if (as !== undefined) headers.set(USER_HEADER, as);
    const response = await app.handle(new Request(`http://localhost${path}`, { headers }));
    return { status: response.status, body: await response.json() };
  }
  return { jobs, get };
}

describe("GET /api/workspaces/:workspaceId/schedules", () => {
  test("passes the workspace and parsed query to the use case and returns a list", async () => {
    const { jobs, get } = setup();
    const result = await get(`/api/workspaces/${WS}/schedules?app=notes&limit=10`, "u-1");
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      object: "list",
      data: [listing],
      hasMore: true,
      nextCursor: "next",
    });
    const [ctx, query] = jobs.listSchedules.mock.calls[0] ?? [];
    expect(ctx?.workspaceId).toBe(WS);
    expect(ctx?.actor.userId).toBe("u-1");
    expect(query).toEqual({ app: "notes", limit: 10 });
  });

  test("a stranger is refused before the query is checked", async () => {
    const { jobs, get } = setup();
    const result = await get(`/api/workspaces/${WS}/schedules?limit=abc`);
    expect(result.status).toBe(401);
    expect(jobs.listSchedules).not.toHaveBeenCalled();
  });

  test("a page larger than the maximum is refused", async () => {
    const { jobs, get } = setup();
    const limit = HOST_LIMITS.schedulesMaxPageSize + 1;
    const result = await get(`/api/workspaces/${WS}/schedules?limit=${limit}`, "u-1");
    expect(result.status).toBe(422);
    expect(jobs.listSchedules).not.toHaveBeenCalled();
  });
});

describe("GET /api/workspaces/:workspaceId/job_runs", () => {
  test("filters by status and returns each run in product words, times as ISO strings", async () => {
    const { jobs, get } = setup();
    const result = await get(`/api/workspaces/${WS}/job_runs?status=failed`, "u-1");
    expect(result.status).toBe(200);
    const expected = INTERNAL_RUNS.map(toJobRunItem).map((item) => ({
      ...item,
      dueAt: item.dueAt.toISOString(),
      finishedAt: item.finishedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    }));
    expect(listEnvelope.parse(result.body).data).toEqual(expected);
    expect(jobs.listJobRuns.mock.calls[0]?.[1]).toEqual({ status: "failed" });
  });

  test("no internal handler, trigger or code name reaches the response", async () => {
    const { get } = setup();
    const result = await get(`/api/workspaces/${WS}/job_runs`, "u-1");
    expect(result.status).toBe(200);
    expect(leakedNames(result.body)).toEqual([]);
  });

  test("an unknown status is refused", async () => {
    const { get } = setup();
    const result = await get(`/api/workspaces/${WS}/job_runs?status=exploded`, "u-1");
    expect(result.status).toBe(422);
  });

  test("the use case's refusal reaches the caller in the shared error shape", async () => {
    const { jobs, get } = setup();
    jobs.listJobRuns.mockImplementation(async () => {
      throw new ForbiddenError("Only workspace owners can see job runs.");
    });
    const result = await get(`/api/workspaces/${WS}/job_runs`, "u-1");
    expect(result.status).toBe(403);
    expect(result.body).toMatchObject({
      code: "forbidden",
      message: "Only workspace owners can see job runs.",
    });
  });
});
