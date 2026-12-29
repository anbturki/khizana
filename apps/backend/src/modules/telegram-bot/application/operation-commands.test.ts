import { describe, expect, test } from "bun:test";
import { NotFoundError, UnprocessableError } from "@anbase/errors";
import { bindOperation, defineOperationSpec, type Operation } from "@khizana/host-sdk";
import type { HostPermission } from "@khizana/shared/host";
import { z } from "zod";
import type { CallContext } from "../../shared/call-context";
import {
  COMMAND_REPLIES,
  COMMAND_RUN_KINDS,
  type CommandRequest,
  createOperationCommands,
} from "./operation-commands";

const spec = defineOperationSpec({
  id: "echo",
  title: "Echo",
  description: "Echoes the text.",
  access: "write",
  destructive: false,
  input: z.object({ text: z.string().min(1) }),
  output: z.object({ text: z.string() }),
  telegram: { command: "demo_echo", description: "echo text: /demo_echo <text>" },
});

const echo: Operation<HostPermission, HostPermission> = bindOperation(spec, {
  async handle(_ctx, input) {
    return { text: input.text };
  },
  parseTelegram: (text) => ({ text }),
  formatTelegram: (output) => `Echo: ${output.text}`,
});

const REQUEST: CommandRequest = {
  userId: "user-1",
  chatId: "chat-1",
  command: "demo_echo",
  argsText: "hello",
  requestId: "req-1",
};

interface Setup {
  readonly workspaces?: readonly string[];
  readonly withApp?: readonly string[];
  readonly failWith?: Error;
}

function build(setup: Setup = {}) {
  const calls: { ctx: CallContext; app: string; operationId: string; input: unknown }[] = [];
  const workspaces = setup.workspaces ?? ["ws-1"];
  const withApp = setup.withApp ?? workspaces;
  const commands = createOperationCommands({
    catalog: { list: () => [{ manifest: { id: "demo" }, operations: [echo] }] },
    directory: {
      listForUser: async () => ({
        items: workspaces.map((id) => ({ id, name: id, createdAt: new Date(0), role: "owner" })),
        nextCursor: null,
        hasMore: false,
      }),
    },
    operations: {
      resolveSurfaces: async (ctx) =>
        withApp.includes(ctx.workspaceId)
          ? [{ app: "demo", name: "Demo", navLabel: "Demo", operations: [] }]
          : [],
      invokeOperation: async (ctx, input) => {
        calls.push({ ctx, ...input });
        if (setup.failWith !== undefined) throw setup.failWith;
        return { output: input.input, refs: [] };
      },
    },
  });
  return { commands, calls };
}

describe("operation commands", () => {
  test("lists and recognises the declared commands", () => {
    const { commands } = build();
    expect(commands.has("demo_echo")).toBe(true);
    expect(commands.has("other")).toBe(false);
    expect(commands.listed()).toEqual([
      { usage: "/demo_echo", description: "echo text: /demo_echo <text>" },
    ]);
  });

  test("runs the operation as the linked member over telegram and formats the output", async () => {
    const { commands, calls } = build();
    const run = await commands.run(REQUEST);
    expect(run).toEqual({ kind: COMMAND_RUN_KINDS.reply, text: "Echo: hello" });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      app: "demo",
      operationId: "echo",
      input: { text: "hello" },
      ctx: {
        workspaceId: "ws-1",
        source: "telegram",
        actor: { kind: "telegram", userId: "user-1", id: "chat-1" },
      },
    });
  });

  test("input that fails the schema gets the usage line and runs nothing", async () => {
    const { commands, calls } = build();
    const run = await commands.run({ ...REQUEST, argsText: "" });
    expect(run.kind).toBe(COMMAND_RUN_KINDS.usage);
    expect(run.text).toContain("/demo_echo <text>");
    expect(calls).toEqual([]);
  });

  test("an app that is in none of the member's workspaces runs nothing", async () => {
    const { commands, calls } = build({ workspaces: ["ws-1"], withApp: [] });
    expect(await commands.run(REQUEST)).toEqual({
      kind: COMMAND_RUN_KINDS.noApp,
      text: COMMAND_REPLIES.noApp,
    });
    expect(calls).toEqual([]);
  });

  test("an app in several workspaces is not guessed", async () => {
    const { commands, calls } = build({ workspaces: ["ws-1", "ws-2"] });
    const run = await commands.run(REQUEST);
    expect(run.kind).toBe(COMMAND_RUN_KINDS.manyWorkspaces);
    expect(calls).toEqual([]);
  });

  test("only the workspace that has the app is used", async () => {
    const { commands, calls } = build({ workspaces: ["ws-1", "ws-2"], withApp: ["ws-2"] });
    await commands.run(REQUEST);
    expect(calls[0]?.ctx.workspaceId).toBe("ws-2");
  });

  test("a validation failure from the app is replied with its messages", async () => {
    const failWith = new UnprocessableError([{ path: "exercise", message: "Two match: A, B." }]);
    const { commands } = build({ failWith });
    expect(await commands.run(REQUEST)).toEqual({
      kind: COMMAND_RUN_KINDS.refused,
      text: "Two match: A, B.",
    });
  });

  test("not found is replied without detail", async () => {
    const { commands } = build({ failWith: new NotFoundError() });
    expect((await commands.run(REQUEST)).text).toBe(COMMAND_REPLIES.notFound);
  });

  test("an unexpected failure is thrown to the router", async () => {
    const { commands } = build({ failWith: new Error("boom") });
    await expect(commands.run(REQUEST)).rejects.toThrow("boom");
  });
});
