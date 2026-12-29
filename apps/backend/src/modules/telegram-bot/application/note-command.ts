import { PAGE_LIMITS } from "@khizana/shared/host";
import type { NoteTarget } from "../../pages/application/page-markdown-use-cases";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { WorkspaceDirectoryPort } from "../../workspaces/core/directory-port";
import {
  COMMAND_RUN_KINDS,
  type CommandRequest,
  type CommandRun,
  type OperationCommands,
} from "./operation-commands";

export const NOTE_COMMAND = "note";
const WORKSPACES_CHECKED = 50;

export const NOTE_REPLIES = {
  usage: "Send /note followed by the text to keep.",
  tooLong: `A note is at most ${PAGE_LIMITS.noteChars} characters.`,
  noSpace: "Create a space in Khizana first; notes go to it.",
  manyWorkspaces: "You have spaces in more than one workspace. Use Khizana on the web for now.",
} as const;

export interface NoteCommandDeps {
  readonly directory: Pick<WorkspaceDirectoryPort, "listForUser">;
  readonly pages: {
    appendNote(ctx: CallContext, text: string): Promise<NoteTarget>;
  };
  readonly spaces: { listSpaces(ctx: CallContext): Promise<readonly unknown[]> };
}

function callOf(request: CommandRequest, workspaceId: string): CallContext {
  return {
    actor: { kind: "telegram", id: request.chatId, userId: request.userId, label: "Telegram" },
    workspaceId,
    requestId: request.requestId,
    source: "telegram",
    miniAppScope: MINI_APP_SCOPE_ALL,
  };
}

function savedReply(target: NoteTarget): string {
  return `Noted in ${target.title === "" ? "your inbox" : target.title}.`;
}

/**
 * Adds the host's own `/note <text>` beside the commands apps declare. The note goes through the
 * same use case as the web and agents, into the one workspace where the member has a space.
 */
export function withNoteCommand(base: OperationCommands, deps: NoteCommandDeps): OperationCommands {
  async function workspacesWithSpaces(request: CommandRequest): Promise<string[]> {
    const page = await deps.directory.listForUser(request.userId, { limit: WORKSPACES_CHECKED });
    const found: string[] = [];
    for (const workspace of page.items) {
      const spaces = await deps.spaces.listSpaces(callOf(request, workspace.id));
      if (spaces.length > 0) found.push(workspace.id);
    }
    return found;
  }

  async function runNote(request: CommandRequest): Promise<CommandRun> {
    const text = request.argsText.trim();
    if (text === "") return { kind: COMMAND_RUN_KINDS.usage, text: NOTE_REPLIES.usage };
    if (text.length > PAGE_LIMITS.noteChars) {
      return { kind: COMMAND_RUN_KINDS.refused, text: NOTE_REPLIES.tooLong };
    }
    const [only, ...rest] = await workspacesWithSpaces(request);
    if (only === undefined) return { kind: COMMAND_RUN_KINDS.refused, text: NOTE_REPLIES.noSpace };
    if (rest.length > 0) {
      return { kind: COMMAND_RUN_KINDS.manyWorkspaces, text: NOTE_REPLIES.manyWorkspaces };
    }
    const target = await deps.pages.appendNote(callOf(request, only), text);
    return { kind: COMMAND_RUN_KINDS.reply, text: savedReply(target) };
  }

  return {
    has: (command) => command === NOTE_COMMAND || base.has(command),
    listed: () => [
      { usage: `/${NOTE_COMMAND} <text>`, description: "keep a note in your inbox page" },
      ...base.listed(),
    ],
    run: (request) => (request.command === NOTE_COMMAND ? runNote(request) : base.run(request)),
  };
}
