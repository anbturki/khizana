import { describe, expect, test } from "bun:test";
import { ConflictError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import {
  type AppRecord,
  createGrantView,
  HOST_SDK_VERSION,
  type HostPermission,
  type MiniApp,
  type MiniAppContext,
  type MiniAppPorts,
  type MiniAppRecords,
  type ReviewGrade,
  type ReviewItemState,
  toCallable,
  validateMiniApp,
  widgetDataInputSchema,
} from "@khizana/host-sdk";
import { z } from "zod";
import { STARTER_CALLS } from "./content/starter-calls";
import { clientCallPracticeApp } from "./index";

const logger = createLogger({ name: "practice-test", level: "silent" });
let now = new Date("2026-11-08T09:00:00.000Z");
const app: MiniApp = clientCallPracticeApp({ logger, clock: () => now });

const call = (id: string, replyIds: string[]) => ({
  id,
  title: `Call ${id}`,
  clientName: "Sam",
  clientRole: "CTO",
  topic: "Migration",
  glossary: [],
  replies: replyIds.map((rid) => ({
    id: rid,
    clientMessage: "When can you start?",
    keyPhrases: [],
    segments: [
      { move: "confirm", text: "We can start Monday" },
      { move: "next-step", text: "and I will send the plan today" },
    ],
  })),
});

function fakes() {
  const rows = new Map<string, AppRecord>();
  const keyOf = (scope: string, collection: string, id: string) => `${scope}/${collection}/${id}`;
  const records: MiniAppRecords = {
    async get(scope, collection, id) {
      return rows.get(keyOf(scope, collection, id)) ?? null;
    },
    async put(input) {
      const k = keyOf(input.scope, input.collection, input.id);
      const current = rows.get(k)?.version ?? 0;
      if (input.expectedVersion !== undefined && input.expectedVersion !== current) {
        throw new ConflictError("conflict");
      }
      const version = current + 1;
      const record = { ...input, version, updatedAt: now };
      rows.set(k, record);
      return record;
    },
    async delete(scope, collection, id) {
      return rows.delete(keyOf(scope, collection, id));
    },
    async list(scope, collection) {
      const prefix = `${scope}/${collection}/`;
      const found = [...rows.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
      return { records: found.sort((a, b) => (a.id < b.id ? -1 : 1)), next: null };
    },
  };
  const cards = new Map<string, ReviewItemState>();
  const satisfied: string[] = [];
  const ports: MiniAppPorts<never, HostPermission> = {
    "records.write": records,
    "review.write": {
      async record(item, grade: ReviewGrade) {
        const due = new Date(now.getTime() + (grade === "again" ? 0 : 86_400_000));
        const state = { ...item, dueAt: due, reps: 1, lapses: 0, lastGrade: grade };
        cards.set(item.itemId, state);
        return state;
      },
      async due() {
        return [...cards.values()].filter((c) => c.dueAt <= now);
      },
      async forget(item) {
        cards.delete(item.itemId);
      },
      async reset() {
        const size = cards.size;
        cards.clear();
        return size;
      },
    },
    "reminders.write": { satisfy: async (key) => void satisfied.push(key) },
  };
  return { ports, satisfied, records };
}

function harness() {
  const { ports, satisfied, records } = fakes();
  const ctx: MiniAppContext<never, HostPermission> = {
    workspaceId: "ws-1",
    app: app.manifest.id,
    actor: { kind: "user", id: "u1", userId: "u1", label: "u1" },
    role: "editor",
    requestId: "r1",
    source: "web",
    settings: {},
    permissions: createGrantView([]),
    ports,
    audit: { record: async () => {} },
    members: { isMember: async (userId) => userId === "u1" },
  };
  async function run(id: string, input: unknown) {
    const found = app.operations.find((o) => o.spec.id === id);
    if (found === undefined) throw new Error(`no operation ${id}`);
    const op = toCallable(found);
    return op.spec.output.parse(await op.handle(ctx, op.spec.input.parse(input)));
  }
  return { run, satisfied, records };
}

describe("client call practice", () => {
  test("the manifest passes host validation", () => {
    expect(validateMiniApp(app, HOST_SDK_VERSION, { validCron: () => true })).toEqual([]);
  });

  test("an import is all or nothing and a repeat changes nothing", async () => {
    const h = harness();
    const bad = { ...call("bad", ["r1"]), replies: [] };
    await expect(h.run("import_calls", { items: [call("a", ["r1"]), bad] })).rejects.toThrow();
    expect((await h.run("list_calls", {})) as { calls: unknown[] }).toEqual({ calls: [] });
    const first = await h.run("import_calls", { items: [call("a", ["r1"])] });
    expect(first).toEqual({ created: 1, updated: 0, unchanged: 0 });
    const again = await h.run("import_calls", { items: [call("a", ["r1"])] });
    expect(again).toEqual({ created: 0, updated: 0, unchanged: 1 });
    const exported = (await h.run("export_calls", {})) as { items: unknown[] };
    expect(exported.items).toHaveLength(1);
  });

  test("an attempt scores by word match, grades it, and a miss is due again at once", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("a", ["r1"])] });
    const good = await h.run("submit_attempt", {
      callId: "a",
      replyId: "r1",
      mode: "recall",
      text: "We can start Monday and I will send the plan today",
    });
    expect(good).toMatchObject({ score: 100, grade: "easy", levelUp: true });
    const miss = await h.run("submit_attempt", {
      callId: "a",
      replyId: "r1",
      mode: "read_write",
      text: "no idea",
    });
    expect(miss).toMatchObject({ grade: "again", levelUp: false });
    const progress = await h.run("get_progress", {});
    expect(progress).toMatchObject({ dueNow: 1 });
  });

  test("today picks due replies first, then new ones, at most ten, once per day", async () => {
    const h = harness();
    await h.run("import_calls", {
      items: [
        call("a", ["r1", "r2", "r3", "r4", "r5", "r6"]),
        call("b", ["r1", "r2", "r3", "r4", "r5", "r6"]),
      ],
    });
    await h.run("submit_attempt", {
      callId: "b",
      replyId: "r3",
      mode: "read_write",
      text: "no idea",
    });
    const today = (await h.run("get_today", {})) as {
      session: { items: { callId: string; replyId: string }[] };
    };
    expect(today.session.items).toHaveLength(10);
    expect(today.session.items[0]).toEqual({ callId: "b", replyId: "r3" });
    expect(today.session.items.filter((i) => i.callId === "b" && i.replyId === "r3")).toHaveLength(
      1,
    );
    const again = await h.run("get_today", {});
    expect(again).toEqual(today);
  });

  test("a session made before any calls existed is rebuilt once calls arrive", async () => {
    const h = harness();
    const empty = (await h.run("get_today", {})) as { session: { items: unknown[] } };
    expect(empty.session.items).toHaveLength(0);
    await h.run("import_calls", { items: [call("a", ["r1", "r2"])] });
    const filled = (await h.run("get_today", {})) as { session: { items: unknown[] } };
    expect(filled.session.items).toHaveLength(2);
  });

  test("a session that points at a deleted call is rebuilt", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("old", ["r1", "r2"])] });
    const first = (await h.run("get_today", {})) as { session: { items: { callId: string }[] } };
    expect(first.session.items.map((i) => i.callId)).toEqual(["old", "old"]);
    await h.run("delete_call", { callId: "old", confirm: true });
    await h.run("import_calls", { items: [call("fresh", ["r1"])] });
    const again = (await h.run("get_today", {})) as { session: { items: { callId: string }[] } };
    expect(again.session.items.map((i) => i.callId)).toEqual(["fresh"]);
  });

  test("the playbook, moves and starter calls are built in and import cleanly", async () => {
    const h = harness();
    const moves = (await h.run("list_moves", {})) as { moves: { id: string }[] };
    expect(moves.moves).toHaveLength(23);
    const one = (await h.run("get_move", { moveId: "frame" })) as {
      move: { label: string } | null;
    };
    expect(one.move?.label).toBe("Open and set the frame");
    expect(((await h.run("get_move", { moveId: "nope" })) as { move: unknown }).move).toBeNull();
    expect(await h.run("load_starter_calls", {})).toEqual({
      created: 12,
      updated: 0,
      unchanged: 0,
    });
    expect(await h.run("load_starter_calls", {})).toEqual({
      created: 0,
      updated: 0,
      unchanged: 12,
    });
    const playbook = (await h.run("get_playbook", {})) as {
      phases: unknown[];
      sources: unknown[];
      moveCounts: Record<string, number>;
    };
    expect(playbook.phases).toHaveLength(6);
    expect(playbook.sources).toHaveLength(24);
    expect(Object.values(playbook.moveCounts).reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
  });

  test("rounds, best scores and the streak work together", async () => {
    const h = harness();
    await h.run("load_starter_calls", {});
    await h.run("get_today", {});
    expect(await h.run("finish_round", { round: 1 })).toMatchObject({
      round1Done: true,
      completed: false,
    });
    expect(await h.run("finish_round", { round: 2 })).toMatchObject({
      round1Done: true,
      completed: true,
      streak: 1,
    });
    expect(h.satisfied).toEqual(["daily_practice"]);
    expect(await h.run("record_call_result", { callId: "scheduling", average: 80 })).toEqual({
      best: 80,
    });
    expect(await h.run("record_call_result", { callId: "scheduling", average: 60 })).toEqual({
      best: 80,
    });
    expect(await h.run("get_progress", {})).toMatchObject({ bests: { scheduling: 80 } });
    await h.run("submit_attempt", {
      callId: "scheduling",
      replyId: "r1",
      mode: "read_write",
      text: "x",
    });
    expect(await h.run("get_progress", {})).toMatchObject({ bests: { scheduling: 80 } });
  });

  test("a checkpoint of 80% passes a call; lower keeps the best step score", async () => {
    const h = harness();
    await h.run("load_starter_calls", {});
    expect(
      await h.run("record_lesson", { callId: "scheduling", step: "reply", average: 70 }),
    ).toEqual({ best: 70, passed: false });
    expect(
      await h.run("record_lesson", { callId: "scheduling", step: "reply", average: 50 }),
    ).toEqual({ best: 70, passed: false });
    expect(
      await h.run("record_lesson", { callId: "scheduling", step: "checkpoint", average: 79 }),
    ).toEqual({ best: 79, passed: false });
    expect(
      await h.run("record_lesson", { callId: "scheduling", step: "checkpoint", average: 85 }),
    ).toEqual({ best: 85, passed: true });
    const progress = (await h.run("get_progress", {})) as {
      path: Record<string, { passed: boolean; steps: Record<string, number> }>;
    };
    expect(progress.path.scheduling).toEqual({
      passed: true,
      steps: { reply: 70, checkpoint: 85 },
    });
  });

  test("attempts build move strength, and today reports the mix it chose", async () => {
    const h = harness();
    await h.run("load_starter_calls", {});
    const fresh = (await h.run("get_today", {})) as {
      session: { mix: { overdue: number; weak: number; fresh: number } };
    };
    expect(fresh.session.mix).toEqual({ overdue: 0, weak: 0, fresh: 10 });
    await h.run("submit_attempt", {
      callId: "scheduling",
      replyId: "r1",
      mode: "recall",
      text: "That sounds like a rough way to start the week. What is the team doing when it freezes?",
    });
    await h.run("submit_attempt", {
      callId: "scheduling",
      replyId: "r2",
      mode: "recall",
      text: "no",
    });
    const progress = (await h.run("get_progress", {})) as { moveStrength: Record<string, number> };
    expect(progress.moveStrength.acknowledge).toBe(100);
    expect(progress.moveStrength.recommend).toBe(0);
    now = new Date("2026-11-09T09:00:00.000Z");
    const next = (await h.run("get_today", {})) as {
      session: { mix: { overdue: number; weak: number; fresh: number } };
    };
    expect(next.session.mix.weak).toBe(1);
    now = new Date("2026-11-08T09:00:00.000Z");
  });

  test("completing a session counts the streak and clears the reminder; a gap resets it", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("a", ["r1"])] });
    await h.run("get_today", {});
    expect(await h.run("complete_session", {})).toEqual({ completed: true, streak: 1 });
    expect(h.satisfied).toEqual(["daily_practice"]);
    now = new Date("2026-11-09T09:00:00.000Z");
    await h.run("get_today", {});
    expect(await h.run("complete_session", {})).toEqual({ completed: true, streak: 2 });
    now = new Date("2026-11-12T09:00:00.000Z");
    expect(await h.run("get_progress", {})).toMatchObject({ streak: 0, sessionsCompleted: 2 });
    now = new Date("2026-11-08T09:00:00.000Z");
  });

  test("calls can be created, updated and edited reply by reply", async () => {
    const h = harness();
    await h.run("create_call", call("a", ["r1"]));
    await expect(h.run("create_call", call("a", ["r1"]))).rejects.toThrow("already exists");
    await expect(
      h.run("update_call", { ...call("missing", ["r1"]), callId: "missing" }),
    ).rejects.toThrow();
    const updated = (await h.run("update_call", {
      ...call("a", ["r1"]),
      callId: "a",
      title: "New",
    })) as {
      call: { title: string };
    };
    expect(updated.call.title).toBe("New");
    const extra = call("a", ["r2"]).replies[0];
    const added = (await h.run("save_reply", { callId: "a", reply: extra })) as {
      call: { replies: unknown[] };
    };
    expect(added.call.replies).toHaveLength(2);
    await h.run("save_reply", { callId: "a", reply: { ...extra, clientMessage: "Changed?" } });
    const after = (await h.run("get_call", { callId: "a" })) as {
      call: { replies: { id: string; clientMessage: string }[] };
    };
    expect(after.call.replies.find((r) => r.id === "r2")?.clientMessage).toBe("Changed?");
    await expect(h.run("delete_reply", { callId: "a", replyId: "r2" })).rejects.toThrow();
    await h.run("delete_reply", { callId: "a", replyId: "r2", confirm: true });
    await expect(
      h.run("delete_reply", { callId: "a", replyId: "r1", confirm: true }),
    ).rejects.toThrow();
  });

  test("editing a reply's text drops its saved schedule, and editing around it does not", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("a", ["r1"])] });
    await h.run("submit_attempt", {
      callId: "a",
      replyId: "r1",
      text: "nothing alike",
      mode: "read_write",
    });
    const due = async () => ((await h.run("get_progress", {})) as { dueNow: number }).dueNow;
    expect(await due()).toBe(1);
    const fetched = (await h.run("get_call", { callId: "a" })) as {
      call: { replies: { id: string; clientMessage: string }[] };
    };
    const reply = fetched.call.replies[0];
    await h.run("save_reply", { callId: "a", reply: { ...reply, clientMessage: "Asked again?" } });
    expect(await due()).toBe(1);
    const edited = {
      ...reply,
      segments: [
        { ...(reply as unknown as { segments: object[] }).segments[0], text: "A new answer." },
      ],
    };
    await h.run("save_reply", { callId: "a", reply: edited });
    expect(await due()).toBe(0);
  });

  test("the replies due widget reads get_progress as a stat the host can show", async () => {
    const h = harness();
    const [widget] = app.manifest.widgets ?? [];
    if (widget === undefined || widget.field === undefined) throw new Error("no widget declared");
    const progress = z.record(z.string(), z.unknown()).parse(await h.run(widget.operation, {}));
    const parsed = widgetDataInputSchema.parse({
      shape: widget.shape,
      data: progress[widget.field],
    });
    expect(parsed).toEqual({ shape: "stat", data: { value: 0, caption: null } });
  });

  test("data an earlier version stored in another shape is skipped, and the starter load replaces it", async () => {
    const h = harness();
    const starterId = STARTER_CALLS[0]?.id ?? "";
    const old = { id: starterId, title: "Old shape", glossary: ["a string"] };
    await h.records.put({ scope: "workspace", collection: "calls", id: starterId, data: old });
    await h.records.put({
      scope: "member",
      collection: "state",
      id: "progress",
      data: { seen: 7 },
    });
    await h.records.put({ scope: "member", collection: "sessions", id: "2026-11-08", data: "x" });
    expect(await h.run("export_calls", {})).toEqual({ items: [] });
    await h.run("get_progress", {});
    await h.run("get_today", {});
    const loaded = (await h.run("load_starter_calls", {})) as { created: number; updated: number };
    expect(loaded.updated).toBeGreaterThanOrEqual(1);
    const after = (await h.run("export_calls", {})) as { items: { id: string }[] };
    expect(after.items.length).toBeGreaterThan(1);
  });

  test("a round remembers which replies were answered, per round, so it resumes", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("a", ["r1", "r2", "r3"])] });
    const today = async () =>
      ((await h.run("get_today", {})) as { session: { answered: { r1: string[]; r2: string[] } } })
        .session.answered;
    expect(await today()).toEqual({ r1: [], r2: [] });
    await h.run("submit_attempt", { callId: "a", replyId: "r1", text: "x", mode: "read_write" });
    await h.run("submit_attempt", { callId: "a", replyId: "r1", text: "x", mode: "read_write" });
    await h.run("submit_attempt", { callId: "a", replyId: "r2", text: "x", mode: "recall" });
    expect(await today()).toEqual({ r1: ["a:r1"], r2: ["a:r2"] });
  });

  test("delete and reset need confirmation in the input, and reset clears the member's progress", async () => {
    const h = harness();
    await h.run("import_calls", { items: [call("a", ["r1"])] });
    await expect(h.run("delete_call", { callId: "a" })).rejects.toThrow();
    await expect(h.run("reset_progress", {})).rejects.toThrow();
    await h.run("submit_attempt", {
      callId: "a",
      replyId: "r1",
      mode: "read_write",
      text: "no idea",
    });
    const reset = (await h.run("reset_progress", { confirm: true })) as { cleared: number };
    expect(reset.cleared).toBeGreaterThan(1);
    expect(await h.run("get_progress", {})).toMatchObject({ dueNow: 0, sessionsCompleted: 0 });
    expect(await h.run("delete_call", { callId: "a", confirm: true })).toEqual({ deleted: true });
  });
});
