import { ConflictError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import {
  type AppRecord,
  createGrantView,
  type HostPermission,
  type MiniApp,
  type MiniAppAuditInput,
  type MiniAppContext,
  type MiniAppRecords,
  type OperationSpec,
  type PublishEventInput,
  toCallable,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { gymApp } from "../index";
import { MEMBER } from "../store";

export interface Caller {
  readonly workspaceId: string;
  readonly userId: string;
}

export interface ListCall {
  readonly collection: string;
  readonly after: string | undefined;
}

/**
 * One shared table for every caller, bound per workspace and member the way the host binds the
 * real records port, and listed in id order with `after` and `limit` like the real store.
 */
export function createFakeHost(start: Date) {
  let now = start;
  const rows = new Map<string, AppRecord>();
  const audits: MiniAppAuditInput[] = [];
  const events: PublishEventInput[] = [];
  const satisfied: string[] = [];
  const listCalls: ListCall[] = [];
  const logger = createLogger({ name: "gym-test", level: "silent" });
  const app: MiniApp = gymApp({ logger, clock: () => now });

  function recordsFor(caller: Caller): MiniAppRecords {
    const owner = (scope: string) => (scope === MEMBER ? caller.userId : "");
    const base = (scope: string, collection: string) =>
      `${caller.workspaceId}|${scope}|${owner(scope)}|${collection}|`;
    return {
      async get(scope, collection, id) {
        return rows.get(base(scope, collection) + id) ?? null;
      },
      async put(input) {
        const key = base(input.scope, input.collection) + input.id;
        const current = rows.get(key)?.version ?? 0;
        if (input.expectedVersion !== undefined && input.expectedVersion !== current) {
          throw new ConflictError("conflict");
        }
        const record: AppRecord = {
          collection: input.collection,
          id: input.id,
          scope: input.scope,
          data: input.data,
          version: current + 1,
          updatedAt: now,
        };
        rows.set(key, record);
        return record;
      },
      async delete(scope, collection, id) {
        return rows.delete(base(scope, collection) + id);
      },
      async list(scope, collection, page = {}) {
        listCalls.push({ collection, after: page.after });
        const prefix = base(scope, collection);
        const limit = page.limit ?? 50;
        const after = page.after;
        const matching = [...rows.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([, record]) => record)
          .filter((record) => after === undefined || record.id > after)
          .sort((a, b) => (a.id < b.id ? -1 : 1));
        const shown = matching.slice(0, limit);
        const last = shown.at(-1);
        const next = matching.length > limit && last !== undefined ? last.id : null;
        return { records: shown, next };
      },
    };
  }

  function contextFor(caller: Caller): MiniAppContext<never, HostPermission> {
    return {
      workspaceId: caller.workspaceId,
      app: app.manifest.id,
      actor: { kind: "user", id: caller.userId, userId: caller.userId, label: caller.userId },
      role: "editor",
      requestId: "request-1",
      source: "mcp",
      settings: {},
      permissions: createGrantView(["records.write", "reminders.write", "events.publish"]),
      ports: {
        "records.write": recordsFor(caller),
        "reminders.write": { satisfy: async (key) => void satisfied.push(key) },
        "events.publish": {
          async publish(input) {
            events.push(input);
            return { eventId: `event-${events.length}` };
          },
        },
      },
      audit: { record: async (input) => void audits.push(input) },
      members: { isMember: async (userId) => userId === caller.userId },
    };
  }

  /** Runs an operation the way the host does: input parsed by its schema, output checked against its own. */
  async function runRaw<I extends z.ZodType, O extends z.ZodType>(
    caller: Caller,
    spec: OperationSpec<I, O>,
    input: unknown,
  ): Promise<z.output<O>> {
    const found = app.operations.find((operation) => operation.spec.id === spec.id);
    if (found === undefined) throw new Error(`no operation ${spec.id}`);
    const output = await toCallable(found).handle(contextFor(caller), spec.input.parse(input));
    return spec.output.parse(output);
  }

  function run<I extends z.ZodType, O extends z.ZodType>(
    caller: Caller,
    spec: OperationSpec<I, O>,
    input: z.input<I>,
  ): Promise<z.output<O>> {
    return runRaw(caller, spec, input);
  }

  return {
    app,
    rows,
    audits,
    events,
    satisfied,
    listCalls,
    run,
    runRaw,
    setNow: (next: Date) => {
      now = next;
    },
  };
}
