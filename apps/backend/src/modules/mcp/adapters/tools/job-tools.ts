import {
  type HostLimits,
  JOB_RUN_STATUSES,
  OPERATION_ACCESS,
  PLATFORM_APP,
  SCHEDULE_KINDS,
  SCHEDULE_STATUSES,
} from "@khizana/shared/host";
import { z } from "zod";
import {
  JOB_RUN_CAUSES,
  JOB_RUN_KINDS,
  type JobRunItem,
  RUN_REASON_CODES,
  toJobRunItem,
} from "../../../jobs/core/job-run-labels";
import type { JobUseCases } from "../../../jobs/core/use-case-types";
import { cursorParam } from "../../../shared/http/request-input";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { appIdParam, isoOrNull, OWNERS_ONLY, pageLimitParam, pageOf } from "./tool-params";

export const JOB_TOOL_NAMES = {
  listSchedules: "platform_list_schedules",
  listRuns: "platform_list_job_runs",
} as const;

const [READ] = OPERATION_ACCESS;

export interface JobToolDeps {
  readonly jobs: Pick<JobUseCases, "listSchedules" | "listJobRuns">;
  readonly limits: HostLimits;
}

function toRunOutput(run: JobRunItem) {
  return {
    ...run,
    dueAt: run.dueAt.toISOString(),
    finishedAt: isoOrNull(run.finishedAt),
    createdAt: run.createdAt.toISOString(),
  };
}

function listSchedules(deps: JobToolDeps): McpTool {
  const maxPage = deps.limits.schedulesMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: JOB_TOOL_NAMES.listSchedules,
      title: "List schedules",
      description:
        "Lists the work apps have scheduled in this workspace, such as a reminder or a nightly " +
        `clean-up, with when each runs next; at most ${maxPage} at a time, from apps the user ` +
        "can open. Use it when the user asks what is scheduled or when something will happen; " +
        "when hasMore is true, pass nextCursor back as cursor.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          app: appIdParam.optional().describe("Only this app's schedules."),
          cursor: cursorParam.optional(),
          limit: pageLimitParam(maxPage).optional(),
        })
        .strict(),
      output: pageOf(
        z.object({
          id: z.string(),
          app: z.string(),
          job: z.string(),
          key: z.string(),
          kind: z.enum(SCHEDULE_KINDS),
          cron: z.string().nullable(),
          runAt: z.string(),
          status: z.enum(SCHEDULE_STATUSES),
        }),
      ),
    },
    async (ctx, input) => {
      const page = await deps.jobs.listSchedules(ctx.call, input);
      return { output: page, refs: [] };
    },
  );
}

function listRuns(deps: JobToolDeps): McpTool {
  const maxPage = deps.limits.jobRunsMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: JOB_TOOL_NAMES.listRuns,
      title: "List job runs",
      description:
        "Lists runs of scheduled and background work in this workspace, each with its status and, " +
        "when it did not succeed, a reason; app is null for Khizana's own upkeep. At most " +
        `${maxPage} at a time. Workspace owners only. Use ` +
        "it when the user asks whether something scheduled ran or why it failed; when hasMore " +
        "is true, pass nextCursor back as cursor.",
      access: READ,
      minRole: OWNERS_ONLY,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          app: appIdParam.optional().describe("Only this app's runs."),
          status: z.enum(JOB_RUN_STATUSES).optional(),
          cursor: cursorParam.optional(),
          limit: pageLimitParam(maxPage).optional(),
        })
        .strict(),
      output: pageOf(
        z.object({
          id: z.string(),
          app: z.string().nullable(),
          kind: z.enum(JOB_RUN_KINDS),
          name: z.string(),
          cause: z.enum(JOB_RUN_CAUSES),
          status: z.enum(JOB_RUN_STATUSES),
          attempts: z.number().int(),
          reason: z.object({ code: z.enum(RUN_REASON_CODES), message: z.string() }).nullable(),
          dueAt: z.string(),
          finishedAt: z.string().nullable(),
          createdAt: z.string(),
        }),
      ),
    },
    async (ctx, input) => {
      const page = await deps.jobs.listJobRuns(ctx.call, input);
      const items = page.items.map((run) => toRunOutput(toJobRunItem(run)));
      const output = { ...page, items };
      return { output, refs: [] };
    },
  );
}

export function createJobTools(deps: JobToolDeps): readonly McpTool[] {
  return [listSchedules(deps), listRuns(deps)];
}
