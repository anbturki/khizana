import {
  BACKUP_SNAPSHOT_STATUSES,
  BACKUP_TARGET_KINDS,
  type HostLimits,
  OPERATION_ACCESS,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { z } from "zod";
import type { BackupUseCases } from "../../../backup/application/backup-use-cases";
import { cursorParam } from "../../../shared/http/request-input";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { OWNERS_ONLY, pageLimitParam, pageOf } from "./tool-params";

export const BACKUP_TOOL_NAMES = {
  request: "platform_request_backup",
  list: "platform_list_backups",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface BackupToolDeps {
  readonly backups: Pick<BackupUseCases, "requestBackup" | "listBackups">;
  readonly limits: HostLimits;
}

function requestBackup(deps: BackupToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: BACKUP_TOOL_NAMES.request,
      title: "Back up this workspace now",
      description:
        "Starts a backup of this workspace now: every app's data and every uploaded file, copied " +
        "off-site. Backups also run daily on their own. Workspace owners only. Use it when the " +
        "user asks for a backup before a big change; check the result with platform_list_backups.",
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: false,
      idempotent: false,
      input: z.object({}).strict(),
      output: z.object({ runId: z.string() }),
    },
    async (ctx) => ({ output: await deps.backups.requestBackup(ctx.call), refs: [] }),
  );
}

function listBackups(deps: BackupToolDeps): McpTool {
  const maxPage = deps.limits.jobRunsMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: BACKUP_TOOL_NAMES.list,
      title: "List backups",
      description:
        "Lists this workspace's backups, newest first, one entry per destination with its date " +
        `and whether it succeeded; at most ${maxPage} at a time. Workspace owners only. Use it ` +
        "when the user asks whether their data is backed up; when hasMore is true, pass " +
        "nextCursor back as cursor.",
      access: READ,
      minRole: OWNERS_ONLY,
      destructive: false,
      idempotent: true,
      input: z
        .object({ cursor: cursorParam.optional(), limit: pageLimitParam(maxPage).optional() })
        .strict(),
      output: pageOf(
        z.object({
          id: z.string(),
          runId: z.string(),
          date: z.string(),
          target: z.enum(BACKUP_TARGET_KINDS),
          status: z.enum(BACKUP_SNAPSHOT_STATUSES),
          objectCount: z.number().int(),
          byteCount: z.number().int(),
          location: z.string().nullable(),
          errorCode: z.string().nullable(),
          createdAt: z.string(),
        }),
      ),
    },
    async (ctx, input) => {
      const page = await deps.backups.listBackups(ctx.call, input);
      const items = page.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      }));
      return { output: { ...page, items }, refs: [] };
    },
  );
}

export function createBackupTools(deps: BackupToolDeps): readonly McpTool[] {
  return [requestBackup(deps), listBackups(deps)];
}
