import { describe, expect, test } from "bun:test";
import {
  createPageHarness,
  OTHER_WORKSPACE,
  USERS,
  WORKSPACE,
} from "../../pages/testing/page-harness";
import { NOTE_COMMAND, NOTE_REPLIES, withNoteCommand } from "./note-command";
import {
  COMMAND_RUN_KINDS,
  type CommandRequest,
  type OperationCommands,
} from "./operation-commands";

const APP_COMMANDS: OperationCommands = {
  has: (command) => command === "log",
  listed: () => [{ usage: "/log", description: "log a set" }],
  run: async () => ({ kind: COMMAND_RUN_KINDS.reply, text: "app ran" }),
};

function directoryOf(workspaceIds: readonly string[]) {
  return {
    async listForUser() {
      const items = workspaceIds.map((id) => ({
        id,
        name: id,
        createdAt: new Date(),
        role: "owner" as const,
      }));
      return { items, hasMore: false, nextCursor: null };
    },
  };
}

function request(argsText: string, userId: string = USERS.editor): CommandRequest {
  return { userId, chatId: "chat-1", command: NOTE_COMMAND, argsText, requestId: "req-1" };
}

describe("/note", () => {
  test("appends the text to the member's inbox page through the page use case", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const commands = withNoteCommand(APP_COMMANDS, {
      directory: directoryOf([WORKSPACE]),
      pages: h.pages,
      spaces: h.spaces,
    });
    const run = await commands.run(request("buy lanterns"));
    expect(run).toEqual({ kind: COMMAND_RUN_KINDS.reply, text: "Noted in Notes." });
    const inbox = await h.pages.getPageMarkdown(h.ctx(), space.rootPageId);
    expect(inbox.projection.markdown).toBe("buy lanterns");
    expect(h.audit.events.at(-1)).toMatchObject({ source: "telegram", action: "page.updated" });
  });

  test("an empty note, a workspace with no space, and spaces in two workspaces get replies", async () => {
    const h = createPageHarness();
    const none = withNoteCommand(APP_COMMANDS, {
      directory: directoryOf([WORKSPACE]),
      pages: h.pages,
      spaces: h.spaces,
    });
    expect((await none.run(request("  "))).text).toBe(NOTE_REPLIES.usage);
    expect((await none.run(request("x"))).text).toBe(NOTE_REPLIES.noSpace);

    await h.spaces.createSpace(h.ctx(), { name: "Mine" });
    // The fake directory lists the same workspace twice to stand in for two with spaces.
    const both = withNoteCommand(APP_COMMANDS, {
      directory: directoryOf([WORKSPACE, WORKSPACE]),
      pages: h.pages,
      spaces: h.spaces,
    });
    expect((await both.run(request("x"))).text).toBe(NOTE_REPLIES.manyWorkspaces);
    const elsewhere = withNoteCommand(APP_COMMANDS, {
      directory: directoryOf([OTHER_WORKSPACE]),
      pages: h.pages,
      spaces: h.spaces,
    });
    expect((await elsewhere.run(request("x", USERS.outsider))).text).toBe(NOTE_REPLIES.noSpace);
  });

  test("app commands still run and are listed after the note", async () => {
    const h = createPageHarness();
    const commands = withNoteCommand(APP_COMMANDS, {
      directory: directoryOf([WORKSPACE]),
      pages: h.pages,
      spaces: h.spaces,
    });
    expect(commands.has(NOTE_COMMAND)).toBe(true);
    expect(commands.has("log")).toBe(true);
    expect(commands.listed().map((entry) => entry.usage)).toEqual(["/note <text>", "/log"]);
    expect((await commands.run({ ...request(""), command: "log" })).text).toBe("app ran");
  });
});
