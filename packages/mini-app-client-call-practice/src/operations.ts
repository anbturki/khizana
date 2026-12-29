import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  type AppRecordScope,
  bindOperation,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppContext,
  type MiniAppRecords,
  type Operation,
  PermissionNotGrantedError,
  type ReviewGrade,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { CAVEATS } from "./content/caveats";
import { FRAMEWORKS } from "./content/frameworks";
import { LANGUAGE_TOOLS } from "./content/language-tools";
import { MOVES } from "./content/moves";
import { PHASES } from "./content/phases";
import { SOURCES } from "./content/sources";
import { STARTER_CALLS } from "./content/starter-calls";
import {
  type AttemptMode,
  attemptSchema,
  type Call,
  COLLECTIONS,
  callSchema,
  DAILY_REMINDER,
  itemId,
  PASS_MARKS,
  PRACTICE_LIMITS,
  REPLY_RUBRIC,
  REVIEW_ITEM_KIND,
  type Reply,
  replyText,
  type Session,
  STATE_RECORD_ID,
  sessionSchema,
  stateSchema,
} from "./model";
import {
  checkStructureSpec,
  completeSessionSpec,
  createCallSpec,
  deleteCallSpec,
  deleteReplySpec,
  exportCallsSpec,
  finishRoundSpec,
  getCallSpec,
  getMoveSpec,
  getPlaybookSpec,
  getProgressSpec,
  getTodaySpec,
  importCallsSpec,
  listCallsSpec,
  listMovesSpec,
  loadStarterCallsSpec,
  recordCallResultSpec,
  recordLessonSpec,
  resetProgressSpec,
  saveReplySpec,
  submitAttemptSpec,
  updateCallSpec,
} from "./spec";
import { diffWords, segmentResults } from "./word-match";

type PracticeContext = MiniAppContext<never, HostPermission>;
type PracticeOperation = Operation<never, HostPermission>;

const MEMBER: AppRecordScope = "member";
const WORKSPACE: AppRecordScope = "workspace";
const DAY_MS = 86_400_000;
const PAGE = 200;

function granted<K extends HostPermission>(
  ctx: PracticeContext,
  permission: K,
): HostPortsByPermission[K] {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  const port = ports[permission];
  if (port === undefined) throw new PermissionNotGrantedError(permission);
  return port;
}

async function listAll(records: MiniAppRecords, scope: AppRecordScope, collection: string) {
  const all = [];
  let after: string | undefined;
  do {
    const page = await records.list(scope, collection, { limit: PAGE, after });
    all.push(...page.records);
    after = page.next ?? undefined;
  } while (after !== undefined);
  return all;
}

/** What an earlier version of the app stored may no longer parse; it is treated as absent, not as a failure. */
function readAs<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

async function loadCalls(records: MiniAppRecords): Promise<Call[]> {
  const stored = await listAll(records, WORKSPACE, COLLECTIONS.calls);
  return stored
    .flatMap((record) => readAs(callSchema, record.data) ?? [])
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

async function loadCall(records: MiniAppRecords, callId: string): Promise<Call | null> {
  const record = await records.get(WORKSPACE, COLLECTIONS.calls, callId);
  return record === null ? null : readAs(callSchema, record.data);
}

function gradeFor(score: number, mode: "read_write" | "recall"): ReviewGrade {
  if (score >= PRACTICE_LIMITS.levelUpPercent)
    return score === 100 && mode === "recall" ? "easy" : "good";
  if (score >= PRACTICE_LIMITS.hardPercent) return "hard";
  return "again";
}

async function loadState(records: MiniAppRecords) {
  const record = await records.get(MEMBER, COLLECTIONS.state, STATE_RECORD_ID);
  const state = readAs(stateSchema, record?.data ?? {}) ?? stateSchema.parse({});
  return { state, version: record?.version ?? 0 };
}

async function saveState(
  records: MiniAppRecords,
  state: z.infer<typeof stateSchema>,
  expectedVersion: number,
): Promise<void> {
  await records.put({
    scope: MEMBER,
    collection: COLLECTIONS.state,
    id: STATE_RECORD_ID,
    data: state,
    expectedVersion,
  });
}

function dateOf(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function streakOf(sessions: readonly Session[], today: string): number {
  const done = new Set(sessions.filter((s) => s.completed).map((s) => s.date));
  const start = done.has(today) ? Date.parse(today) : Date.parse(today) - DAY_MS;
  let streak = 0;
  for (let day = start; done.has(dateOf(new Date(day))); day -= DAY_MS) streak += 1;
  return streak;
}

async function loadSessions(records: MiniAppRecords): Promise<Session[]> {
  const stored = await listAll(records, MEMBER, COLLECTIONS.sessions);
  return stored.flatMap((record) => readAs(sessionSchema, record.data) ?? []);
}

function plainMove(move: (typeof MOVES)[number]) {
  return { ...move, sources: [...move.sources], tips: [...move.tips] };
}

function validCall(candidate: unknown): Call {
  const result = callSchema.safeParse(candidate);
  if (result.success) return result.data;
  throw new UnprocessableError(
    result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
  );
}

function findReply(call: Call | null, replyId: string): Reply {
  const reply = call?.replies.find((candidate) => candidate.id === replyId);
  if (reply === undefined) throw new NotFoundError();
  return reply;
}

export function createPracticeOperations(clock: () => Date): PracticeOperation[] {
  const records = (ctx: PracticeContext) => granted(ctx, "records.write");
  const review = (ctx: PracticeContext) => granted(ctx, "review.write");

  const listCalls = bindOperation(listCallsSpec, {
    parseTelegram: () => ({}),
    formatTelegram: ({ calls }) =>
      calls.length === 0
        ? "No calls yet."
        : calls.map((c) => `${c.id}: ${c.title} (${c.replyCount} replies)`).join("\n"),
    async handle(ctx) {
      const calls = await loadCalls(records(ctx));
      return {
        calls: calls.map((c) => ({
          id: c.id,
          title: c.title,
          clientName: c.clientName,
          topic: c.topic,
          replyCount: c.replies.length,
        })),
      };
    },
  });

  const getCall = bindOperation(getCallSpec, {
    async handle(ctx, input) {
      return { call: await loadCall(records(ctx), input.callId) };
    },
  });

  async function upsertCalls(ctx: PracticeContext, calls: readonly Call[]) {
    const store = records(ctx);
    const counts = { created: 0, updated: 0, unchanged: 0 };
    for (const call of calls) {
      const existing = await store.get(WORKSPACE, COLLECTIONS.calls, call.id);
      if (existing === null) counts.created += 1;
      else if (JSON.stringify(readAs(callSchema, existing.data)) === JSON.stringify(call)) {
        counts.unchanged += 1;
        continue;
      } else counts.updated += 1;
      await store.put({ scope: WORKSPACE, collection: COLLECTIONS.calls, id: call.id, data: call });
    }
    return counts;
  }

  const importCalls = bindOperation(importCallsSpec, {
    async handle(ctx, input) {
      const parsed = input.items.map((item, index) => ({
        index,
        result: callSchema.safeParse(item),
      }));
      const issues = parsed.flatMap(({ index, result }) =>
        result.success
          ? []
          : result.error.issues.map((issue) => ({
              path: `items.${index}.${issue.path.join(".")}`,
              message: issue.message,
            })),
      );
      if (issues.length > 0) throw new UnprocessableError(issues);
      const calls = parsed.flatMap(({ result }) => (result.success ? [result.data] : []));
      return upsertCalls(ctx, calls);
    },
  });

  const exportCalls = bindOperation(exportCallsSpec, {
    async handle(ctx) {
      return { items: await loadCalls(records(ctx)) };
    },
  });

  const submitAttempt = bindOperation(submitAttemptSpec, {
    async handle(ctx, input) {
      const store = records(ctx);
      const reply = findReply(await loadCall(store, input.callId), input.replyId);
      const diff = diffWords(replyText(reply), input.text);
      const { score } = diff;
      const grade = gradeFor(score, input.mode);
      const key = itemId(input.callId, input.replyId);
      const state = await review(ctx).record({ itemKind: REVIEW_ITEM_KIND, itemId: key }, grade);
      const at = clock().toISOString();
      const attempt = attemptSchema.parse({
        id: `${at}-${crypto.randomUUID().slice(0, 8)}`,
        callId: input.callId,
        replyId: input.replyId,
        mode: input.mode,
        text: input.text,
        score,
        at,
      });
      await store.put({
        scope: MEMBER,
        collection: COLLECTIONS.attempts,
        id: attempt.id,
        data: attempt,
      });
      const { state: progress, version } = await loadState(store);
      const moves = { ...progress.moves };
      for (const result of segmentResults(reply.segments, diff)) {
        const before = moves[result.move] ?? { sum: 0, n: 0 };
        moves[result.move] = { sum: before.sum + result.ratio, n: before.n + 1 };
      }
      const seen =
        progress.seen.includes(key) || progress.seen.length >= PRACTICE_LIMITS.seenMax
          ? progress.seen
          : [...progress.seen, key];
      await saveState(store, { ...progress, seen, moves }, version);
      await markAnswered(store, dateOf(clock()), key, input.mode);
      await ctx.audit.record({
        verb: "attempted",
        target: { kind: "reply", id: key },
        summary: { score, mode: input.mode },
      });
      return {
        score,
        grade,
        levelUp: score >= PRACTICE_LIMITS.levelUpPercent,
        segments: segmentResults(reply.segments, diff).map((result) => ({
          move: result.move,
          score: Math.round(result.ratio * 100),
        })),
        dueAt: state.dueAt.toISOString(),
      };
    },
  });

  const getToday = bindOperation(getTodaySpec, {
    parseTelegram: () => ({}),
    formatTelegram: ({ session }) =>
      `Today: ${session.items.length} replies${session.completed ? ", done" : ""}.`,
    async handle(ctx) {
      const store = records(ctx);
      const today = dateOf(clock());
      const existing = await store.get(MEMBER, COLLECTIONS.sessions, today);
      const saved = existing === null ? null : readAs(sessionSchema, existing.data);
      const calls = await loadCalls(store);
      const known = new Set(calls.flatMap((c) => c.replies.map((r) => itemId(c.id, r.id))));
      const usable =
        saved !== null &&
        (saved.completed ||
          (saved.items.length > 0 &&
            saved.items.every((i) => known.has(itemId(i.callId, i.replyId)))));
      if (saved !== null && usable) return { session: saved };
      const due = await review(ctx).due(PRACTICE_LIMITS.sessionSize);
      const dueKnown = due.filter((state) => known.has(state.itemId));
      const items = dueKnown.map((state) => toRef(state.itemId));
      const weak = dueKnown.filter(
        (state) => state.lastGrade === "again" || state.lastGrade === "hard",
      ).length;
      const dueCount = items.length;
      const seen = new Set((await loadState(store)).state.seen);
      for (const call of calls) {
        for (const reply of call.replies) {
          const key = itemId(call.id, reply.id);
          if (items.length >= PRACTICE_LIMITS.sessionSize) break;
          if (!seen.has(key) && !items.some((i) => itemId(i.callId, i.replyId) === key)) {
            items.push({ callId: call.id, replyId: reply.id });
          }
        }
      }
      const session: Session = {
        date: today,
        items,
        mix: { overdue: dueCount - weak, weak, fresh: items.length - dueCount },
        round1Done: false,
        answered: { r1: [], r2: [] },
        completed: false,
        completedAt: null,
      };
      await store.put({
        scope: MEMBER,
        collection: COLLECTIONS.sessions,
        id: today,
        data: session,
      });
      return { session };
    },
  });

  async function finishRound(ctx: PracticeContext, round: 1 | 2) {
    const store = records(ctx);
    const today = dateOf(clock());
    const existing = await store.get(MEMBER, COLLECTIONS.sessions, today);
    const streak = async () => streakOf(await loadSessions(store), today);
    if (existing === null) return { round1Done: false, completed: false, streak: await streak() };
    const saved = readAs(sessionSchema, existing.data);
    if (saved === null) return { round1Done: false, completed: false, streak: await streak() };
    const done = round === 2;
    const session = {
      ...saved,
      round1Done: true,
      completed: saved.completed || done,
      completedAt: saved.completedAt ?? (done ? clock().toISOString() : null),
    };
    await store.put({
      scope: MEMBER,
      collection: COLLECTIONS.sessions,
      id: today,
      data: session,
      expectedVersion: existing.version,
    });
    if (done && !saved.completed) {
      const reminders = (ctx.ports as Partial<HostPortsByPermission>)["reminders.write"];
      await reminders?.satisfy(DAILY_REMINDER);
      await ctx.audit.record({ verb: "completed", target: { kind: "session", id: today } });
    }
    return { round1Done: true, completed: session.completed, streak: await streak() };
  }

  const completeSession = bindOperation(completeSessionSpec, {
    async handle(ctx) {
      const { completed, streak } = await finishRound(ctx, 2);
      return { completed, streak };
    },
  });

  const finishRoundOp = bindOperation(finishRoundSpec, {
    async handle(ctx, input) {
      return finishRound(ctx, input.round);
    },
  });

  const recordCallResult = bindOperation(recordCallResultSpec, {
    async handle(ctx, input) {
      const store = records(ctx);
      await existingCall(ctx, input.callId);
      const { state, version } = await loadState(store);
      const best = Math.max(state.bests[input.callId] ?? 0, input.average);
      await saveState(
        store,
        { ...state, bests: { ...state.bests, [input.callId]: best } },
        version,
      );
      return { best };
    },
  });

  const recordLesson = bindOperation(recordLessonSpec, {
    async handle(ctx, input) {
      const store = records(ctx);
      await existingCall(ctx, input.callId);
      const { state, version } = await loadState(store);
      const entry = state.path[input.callId] ?? { steps: {}, passed: false };
      const best = Math.max(entry.steps[input.step] ?? 0, input.average);
      const passed =
        entry.passed || (input.step === "checkpoint" && input.average >= PASS_MARKS.checkpoint);
      const path = {
        ...state.path,
        [input.callId]: { steps: { ...entry.steps, [input.step]: best }, passed },
      };
      await saveState(store, { ...state, path }, version);
      return { best, passed };
    },
  });

  const loadStarterCalls = bindOperation(loadStarterCallsSpec, {
    async handle(ctx) {
      return upsertCalls(
        ctx,
        STARTER_CALLS.map((call) => validCall(call)),
      );
    },
  });

  const listMoves = bindOperation(listMovesSpec, {
    async handle() {
      return { moves: MOVES.map(plainMove) };
    },
  });

  const getMove = bindOperation(getMoveSpec, {
    async handle(_ctx, input) {
      const move = MOVES.find((candidate) => candidate.id === input.moveId);
      return { move: move === undefined ? null : plainMove(move) };
    },
  });

  const getPlaybook = bindOperation(getPlaybookSpec, {
    async handle(ctx) {
      const calls = await loadCalls(records(ctx));
      const moveCounts: Record<string, number> = {};
      for (const call of calls) {
        for (const reply of call.replies) {
          for (const segment of reply.segments) {
            moveCounts[segment.move] = (moveCounts[segment.move] ?? 0) + 1;
          }
        }
      }
      return {
        phases: PHASES.map((phase) => ({ ...phase, moves: [...phase.moves] })),
        moves: MOVES.map(plainMove),
        frameworks: FRAMEWORKS.map((framework) => ({ ...framework, moves: [...framework.moves] })),
        languageTools: LANGUAGE_TOOLS.map((tool) => ({ ...tool, sources: [...tool.sources] })),
        caveats: [...CAVEATS],
        sources: SOURCES.map((source) => ({ ...source })),
        moveCounts,
      };
    },
  });

  const getProgress = bindOperation(getProgressSpec, {
    parseTelegram: () => ({}),
    formatTelegram: (p) => `Streak ${p.streak}, ${p.sessionsCompleted} sessions, ${p.dueNow} due.`,
    async handle(ctx) {
      const sessions = await loadSessions(records(ctx));
      const due = await review(ctx).due(PRACTICE_LIMITS.seenMax);
      const loaded = (await loadState(records(ctx))).state;
      return {
        streak: streakOf(sessions, dateOf(clock())),
        sessionsCompleted: sessions.filter((s) => s.completed).length,
        dueNow: due.length,
        bests: loaded.bests,
        moveStrength: Object.fromEntries(
          Object.entries(loaded.moves).map(([move, { sum, n }]) => [
            move,
            n === 0 ? 0 : Math.round((sum / n) * 100),
          ]),
        ),
        path: loaded.path,
      };
    },
  });

  const checkStructure = bindOperation(checkStructureSpec, {
    async handle(ctx, input) {
      const reply = findReply(await loadCall(records(ctx), input.callId), input.replyId);
      const judge = granted(ctx, "ai.judge");
      const moves = reply.segments.map((s, i) => `${i + 1}. ${s.move}: ${s.text}`).join("\n");
      const judgement = await judge.judge({
        rubric: REPLY_RUBRIC,
        text: `Client said: ${reply.clientMessage}\nExpected structure:\n${moves}\nMember reply: ${input.text}`,
      });
      return { verdicts: [...judgement.verdicts], coaching: judgement.coaching };
    },
  });

  const deleteCall = bindOperation(deleteCallSpec, {
    async handle(ctx, input) {
      const before = await loadCall(records(ctx), input.callId);
      const deleted = await records(ctx).delete(WORKSPACE, COLLECTIONS.calls, input.callId);
      if (before !== null) await forgetEditedReplies(ctx, before, null);
      return { deleted };
    },
  });

  const resetProgress = bindOperation(resetProgressSpec, {
    async handle(ctx) {
      const store = records(ctx);
      let cleared = await review(ctx).reset();
      for (const collection of [COLLECTIONS.attempts, COLLECTIONS.sessions, COLLECTIONS.state]) {
        for (const record of await listAll(store, MEMBER, collection)) {
          if (await store.delete(MEMBER, collection, record.id)) cleared += 1;
        }
      }
      return { cleared };
    },
  });

  async function writeCall(
    ctx: PracticeContext,
    call: Call,
    expectedVersion?: number,
  ): Promise<Call> {
    await records(ctx).put({
      scope: WORKSPACE,
      collection: COLLECTIONS.calls,
      id: call.id,
      data: call,
      expectedVersion,
    });
    return call;
  }

  async function markAnswered(
    store: MiniAppRecords,
    day: string,
    key: string,
    mode: AttemptMode,
  ): Promise<void> {
    const existing = await store.get(MEMBER, COLLECTIONS.sessions, day);
    const session = existing === null ? null : readAs(sessionSchema, existing.data);
    const inSession = session?.items.some((item) => itemId(item.callId, item.replyId) === key);
    if (session === null || !inSession) return;
    const round = mode === "recall" ? "r2" : "r1";
    if (session.answered[round].includes(key)) return;
    const answered = { ...session.answered, [round]: [...session.answered[round], key] };
    await store.put({
      scope: MEMBER,
      collection: COLLECTIONS.sessions,
      id: day,
      data: { ...session, answered },
    });
  }

  async function forgetEditedReplies(
    ctx: PracticeContext,
    before: Call,
    after: Call | null,
  ): Promise<void> {
    const kept = new Map((after?.replies ?? []).map((reply) => [reply.id, reply]));
    const stale = before.replies.filter((reply) => {
      const next = kept.get(reply.id);
      return next === undefined || JSON.stringify(next.segments) !== JSON.stringify(reply.segments);
    });
    if (stale.length === 0) return;
    const keys = new Set(stale.map((reply) => itemId(before.id, reply.id)));
    for (const key of keys) {
      await review(ctx).forget({ itemKind: REVIEW_ITEM_KIND, itemId: key });
    }
    const store = records(ctx);
    const { state, version } = await loadState(store);
    await saveState(store, { ...state, seen: state.seen.filter((key) => !keys.has(key)) }, version);
  }

  async function existingCall(ctx: PracticeContext, callId: string): Promise<Call> {
    const call = await loadCall(records(ctx), callId);
    if (call === null) throw new NotFoundError();
    return call;
  }

  const createCall = bindOperation(createCallSpec, {
    async handle(ctx, input) {
      try {
        return { call: await writeCall(ctx, input, 0) };
      } catch (error) {
        if (error instanceof ConflictError) {
          throw new ConflictError("A call with that id already exists.");
        }
        throw error;
      }
    },
  });

  const updateCall = bindOperation(updateCallSpec, {
    async handle(ctx, input) {
      const before = await existingCall(ctx, input.callId);
      const { callId, ...fields } = input;
      const call = await writeCall(ctx, validCall({ ...fields, id: callId }));
      await forgetEditedReplies(ctx, before, call);
      return { call };
    },
  });

  const saveReply = bindOperation(saveReplySpec, {
    async handle(ctx, input) {
      const call = await existingCall(ctx, input.callId);
      const known = call.replies.some((reply) => reply.id === input.reply.id);
      const replies = known
        ? call.replies.map((reply) => (reply.id === input.reply.id ? input.reply : reply))
        : [...call.replies, input.reply];
      const next = validCall({ ...call, replies });
      const saved = await writeCall(ctx, next);
      await forgetEditedReplies(ctx, call, saved);
      return { call: saved };
    },
  });

  const deleteReply = bindOperation(deleteReplySpec, {
    async handle(ctx, input) {
      const call = await existingCall(ctx, input.callId);
      const replies = call.replies.filter((reply) => reply.id !== input.replyId);
      if (replies.length === call.replies.length) throw new NotFoundError();
      const next = validCall({ ...call, replies });
      const saved = await writeCall(ctx, next);
      await forgetEditedReplies(ctx, call, saved);
      return { call: saved };
    },
  });

  return [
    listCalls,
    loadStarterCalls,
    listMoves,
    getMove,
    getPlaybook,
    finishRoundOp,
    recordCallResult,
    recordLesson,
    createCall,
    updateCall,
    saveReply,
    deleteReply,
    getCall,
    importCalls,
    exportCalls,
    submitAttempt,
    getToday,
    completeSession,
    getProgress,
    checkStructure,
    deleteCall,
    resetProgress,
  ];
}

function toRef(key: string): { callId: string; replyId: string } {
  const [callId = "", replyId = ""] = key.split(":");
  return { callId, replyId };
}
