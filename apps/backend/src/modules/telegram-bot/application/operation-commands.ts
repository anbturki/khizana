import { ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type { Operation } from "@khizana/host-sdk";
import type { HostPermission } from "@khizana/shared/host";
import type { OperationUseCases } from "../../mini-apps/core/operation-use-cases";
import { MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { WorkspaceDirectoryPort } from "../../workspaces/core/directory-port";
import type { CommandHelp } from "./bot-replies";

export const COMMAND_RUN_KINDS = {
  reply: "reply",
  usage: "usage",
  refused: "refused",
  noApp: "no_app",
  manyWorkspaces: "many_workspaces",
} as const;
export type CommandRunKind = (typeof COMMAND_RUN_KINDS)[keyof typeof COMMAND_RUN_KINDS];

export interface CommandRun {
  readonly kind: CommandRunKind;
  readonly text: string;
}

export interface CommandRequest {
  readonly userId: string;
  readonly chatId: string;
  readonly command: string;
  readonly argsText: string;
  readonly requestId: string;
}

/** The commands mini-apps declare on their operations, run for the member a chat is linked to. */
export interface OperationCommands {
  has(command: string): boolean;
  listed(): readonly CommandHelp[];
  run(request: CommandRequest): Promise<CommandRun>;
}

export interface CommandApp {
  readonly manifest: { readonly id: string };
  readonly operations: readonly Operation<HostPermission, HostPermission>[];
}

export interface OperationCommandsDeps {
  readonly catalog: { list(): readonly CommandApp[] };
  readonly directory: Pick<WorkspaceDirectoryPort, "listForUser">;
  readonly operations: Pick<OperationUseCases, "invokeOperation" | "resolveSurfaces">;
}

const WORKSPACES_CHECKED = 50;
const LINE = "\n";

export const COMMAND_REPLIES = {
  noApp: "That app is not available in your workspace. Add it in Khizana first.",
  manyWorkspaces:
    "This app is in more than one of your workspaces. Use Khizana on the web for now.",
  forbidden: "You cannot do that in this workspace.",
  notFound: "Nothing found for that.",
  done: "Done.",
} as const;

interface BoundCommand {
  readonly app: string;
  readonly operation: Operation<HostPermission, HostPermission>;
}

function usageReply(description: string): string {
  return `That did not look right. Use: ${description}`;
}

function issuesReply(error: UnprocessableError): string {
  return error.issues.map((issue) => issue.message).join(LINE);
}

export function createOperationCommands(deps: OperationCommandsDeps): OperationCommands {
  const { catalog, directory, operations } = deps;

  function bound(): readonly BoundCommand[] {
    return catalog
      .list()
      .flatMap((app) =>
        app.operations
          .filter((operation) => operation.spec.telegram !== undefined)
          .map((operation) => ({ app: app.manifest.id, operation })),
      );
  }

  function find(command: string): BoundCommand | undefined {
    return bound().find((entry) => entry.operation.spec.telegram?.command === command);
  }

  async function workspacesWithApp(request: CommandRequest, app: string): Promise<string[]> {
    const page = await directory.listForUser(request.userId, { limit: WORKSPACES_CHECKED });
    const found: string[] = [];
    for (const workspace of page.items) {
      const surfaces = await operations
        .resolveSurfaces(callOf(request, workspace.id))
        .catch(() => []);
      if (surfaces.some((surface) => surface.app === app)) found.push(workspace.id);
    }
    return found;
  }

  function callOf(request: CommandRequest, workspaceId: string) {
    return {
      actor: {
        kind: "telegram",
        id: request.chatId,
        userId: request.userId,
        label: "Telegram",
      },
      workspaceId,
      requestId: request.requestId,
      source: "telegram",
      miniAppScope: MINI_APP_SCOPE_ALL,
    } as const;
  }

  async function invoke(
    request: CommandRequest,
    entry: BoundCommand,
    workspaceId: string,
  ): Promise<CommandRun> {
    const { operation } = entry;
    const description = operation.spec.telegram?.description ?? "";
    const parsed = operation.spec.input.safeParse(operation.parseTelegram?.(request.argsText));
    if (!parsed.success) return { kind: COMMAND_RUN_KINDS.usage, text: usageReply(description) };
    try {
      const result = await operations.invokeOperation(callOf(request, workspaceId), {
        app: entry.app,
        operationId: operation.spec.id,
        input: parsed.data,
      });
      const text = operation.formatTelegram?.(result.output) ?? COMMAND_REPLIES.done;
      return { kind: COMMAND_RUN_KINDS.reply, text };
    } catch (error) {
      if (error instanceof UnprocessableError) {
        return { kind: COMMAND_RUN_KINDS.refused, text: issuesReply(error) };
      }
      if (error instanceof ForbiddenError) {
        return { kind: COMMAND_RUN_KINDS.refused, text: COMMAND_REPLIES.forbidden };
      }
      if (error instanceof NotFoundError) {
        return { kind: COMMAND_RUN_KINDS.refused, text: COMMAND_REPLIES.notFound };
      }
      throw error;
    }
  }

  return {
    has: (command) => find(command) !== undefined,

    listed: () =>
      bound().flatMap(({ operation }) => {
        const binding = operation.spec.telegram;
        if (binding === undefined) return [];
        return [{ usage: `/${binding.command}`, description: binding.description }];
      }),

    async run(request) {
      const entry = find(request.command);
      if (entry === undefined)
        return { kind: COMMAND_RUN_KINDS.noApp, text: COMMAND_REPLIES.noApp };
      const workspaces = await workspacesWithApp(request, entry.app);
      const [only, ...rest] = workspaces;
      if (only === undefined) {
        return { kind: COMMAND_RUN_KINDS.noApp, text: COMMAND_REPLIES.noApp };
      }
      if (rest.length > 0) {
        return { kind: COMMAND_RUN_KINDS.manyWorkspaces, text: COMMAND_REPLIES.manyWorkspaces };
      }
      return invoke(request, entry, only);
    },
  };
}
