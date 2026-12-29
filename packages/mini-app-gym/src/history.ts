import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import { loadExercise } from "./library";
import {
  COLLECTIONS,
  daySetsPrefix,
  exerciseSetsPrefix,
  type Session,
  type SetLog,
  sessionSchema,
  setLogSchema,
} from "./model";
import { findSession } from "./sessions";
import { deleteSessionSpec, getHistorySpec } from "./spec";
import {
  type GymContext,
  type GymOperation,
  listAll,
  listByPrefix,
  MEMBER,
  readAs,
  recordsOf,
} from "./store";

interface DateRange {
  readonly from?: string;
  readonly to?: string;
}

function inRange(date: string, range: DateRange): boolean {
  if (range.from !== undefined && date < range.from) return false;
  return range.to === undefined || date <= range.to;
}

async function setsWithPrefix(records: MiniAppRecords, prefix: string): Promise<SetLog[]> {
  const found = await listByPrefix(records, MEMBER, COLLECTIONS.setLogs, prefix);
  return found.flatMap((record) => readAs(setLogSchema, record.data) ?? []);
}

function historySet(set: SetLog) {
  return { id: set.id, reps: set.reps, seconds: set.seconds, weight: set.weight };
}

function sessionExerciseIds(session: Session): string[] {
  return [...new Set(session.entries.map((entry) => entry.exerciseId))];
}

async function sessionHistory(records: MiniAppRecords, session: Session) {
  const entries = [];
  for (const exerciseId of sessionExerciseIds(session)) {
    const sets = await setsWithPrefix(records, daySetsPrefix(exerciseId, session.date));
    const first = session.entries.find((entry) => entry.exerciseId === exerciseId);
    if (first === undefined || sets.length === 0) continue;
    entries.push({
      exerciseId,
      exerciseName: first.exerciseName,
      section: first.section,
      sets: sets.map(historySet),
    });
  }
  return {
    date: session.date,
    dayLabel: session.dayLabel,
    completed: session.completed,
    entries,
  };
}

async function exerciseHistory(
  records: MiniAppRecords,
  exerciseId: string,
  range: DateRange,
  limit: number,
) {
  const sets = await setsWithPrefix(records, exerciseSetsPrefix(exerciseId));
  const dates = [...new Set(sets.map((set) => set.date))]
    .filter((date) => inRange(date, range))
    .sort()
    .reverse()
    .slice(0, limit);
  const sessions = [];
  for (const date of dates) {
    const daySets = sets.filter((set) => set.date === date);
    const session = (await findSession(records, date))?.value ?? null;
    const entry = session?.entries.find((candidate) => candidate.exerciseId === exerciseId);
    sessions.push({
      date,
      dayLabel: session?.dayLabel ?? "",
      completed: session?.completed ?? false,
      entries: [
        {
          exerciseId,
          exerciseName: daySets[0]?.exerciseName ?? "",
          section: entry?.section ?? null,
          sets: daySets.map(historySet),
        },
      ],
    });
  }
  return { sessions };
}

async function rangeHistory(records: MiniAppRecords, range: DateRange, limit: number) {
  const all = await listAll(records, MEMBER, COLLECTIONS.sessions, sessionSchema);
  const chosen = all
    .filter((session) => inRange(session.date, range))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
  const sessions = [];
  for (const session of chosen) sessions.push(await sessionHistory(records, session));
  return { sessions };
}

export function createHistoryOperations(): GymOperation[] {
  const getHistory = bindOperation(getHistorySpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const range = { from: input.from, to: input.to };
      if (input.exerciseId === undefined) return rangeHistory(records, range, input.limit);
      await loadExercise(records, input.exerciseId);
      return exerciseHistory(records, input.exerciseId, range, input.limit);
    },
  });

  const deleteSession = bindOperation(deleteSessionSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const found = await findSession(records, input.date);
      if (found === null) return { deleted: false, setsDeleted: 0 };
      let setsDeleted = 0;
      for (const exerciseId of sessionExerciseIds(found.value)) {
        const prefix = daySetsPrefix(exerciseId, input.date);
        for (const record of await listByPrefix(records, MEMBER, COLLECTIONS.setLogs, prefix)) {
          if (await records.delete(MEMBER, COLLECTIONS.setLogs, record.id)) setsDeleted += 1;
        }
      }
      const deleted = await records.delete(MEMBER, COLLECTIONS.sessions, input.date);
      return { deleted, setsDeleted };
    },
  });

  return [getHistory, deleteSession];
}
