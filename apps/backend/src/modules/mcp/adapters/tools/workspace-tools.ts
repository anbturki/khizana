import {
  type HostLimits,
  OPERATION_ACCESS,
  PLATFORM_APP,
  WORKSPACE_ROLES,
} from "@khizana/shared/host";
import { z } from "zod";
import { cursorParam } from "../../../shared/http/request-input";
import type { WorkspaceUseCases } from "../../../workspaces/core/workspace-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { pageLimitParam, pageOf } from "./tool-params";

export const WORKSPACE_TOOL_NAMES = {
  get: "platform_get_workspace",
  listMembers: "platform_list_members",
} as const;

const [READ] = OPERATION_ACCESS;

export interface WorkspaceToolDeps {
  readonly workspaces: Pick<WorkspaceUseCases, "get" | "listMembers">;
  readonly limits: HostLimits;
}

function get(deps: WorkspaceToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WORKSPACE_TOOL_NAMES.get,
      title: "Show this workspace",
      description:
        "Shows the workspace this connection acts in: its name, when it was made, and the " +
        "user's role in it. Use it when the user asks which workspace you are working in.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        id: z.string(),
        name: z.string(),
        role: z.enum(WORKSPACE_ROLES),
        createdAt: z.string(),
      }),
    },
    async (ctx) => {
      const workspace = await deps.workspaces.get(ctx.call);
      const output = { ...workspace, createdAt: workspace.createdAt.toISOString() };
      return { output, refs: [] };
    },
  );
}

function listMembers(deps: WorkspaceToolDeps): McpTool {
  const maxPage = deps.limits.directoryMaxPageSize;
  return defineTool(
    PLATFORM_APP,
    {
      name: WORKSPACE_TOOL_NAMES.listMembers,
      title: "List members",
      description:
        "Lists the people in this workspace with their role and email, oldest member first, at " +
        `most ${maxPage} at a time. Use it when the user asks who is in the workspace or what ` +
        "role someone has; when hasMore is true, pass nextCursor back as cursor.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          cursor: cursorParam.optional(),
          limit: pageLimitParam(maxPage).optional(),
        })
        .strict(),
      output: pageOf(
        z.object({
          memberId: z.string(),
          userId: z.string(),
          name: z.string(),
          email: z.string(),
          role: z.enum(WORKSPACE_ROLES),
          joinedAt: z.string(),
        }),
      ),
    },
    async (ctx, input) => {
      const page = await deps.workspaces.listMembers(ctx.call, input);
      const items = page.items.map((member) => ({
        memberId: member.id,
        userId: member.userId,
        name: member.name,
        email: member.email,
        role: member.role,
        joinedAt: member.joinedAt.toISOString(),
      }));
      return { output: { items, hasMore: page.hasMore, nextCursor: page.nextCursor }, refs: [] };
    },
  );
}

export function createWorkspaceTools(deps: WorkspaceToolDeps): readonly McpTool[] {
  return [get(deps), listMembers(deps)];
}
