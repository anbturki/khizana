import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import { resolveExercise } from "./exercise-names";
import { loadExercise, loadExercises, saveExercise } from "./library";
import {
  COLLECTIONS,
  daySetsPrefix,
  type Exercise,
  GYM_EVENTS,
  GYM_KINDS,
  type MeasurementUnit,
  SECTION_KINDS,
  type Session,
  type SessionEntry,
  type SetLog,
  setLogKey,
  setLogSchema,
  WORKOUT_REMINDER,
} from "./model";
import {
  draftSession,
  entryForSet,
  entryOf,
  findSession,
  isDone,
  loggedSetsOf,
  openSession,
  replaceEntry,
  resolveDate,
  writeSession,
} from "./sessions";
import {
  completeItemSpec,
  finishSessionSpec,
  getTodaySpec,
  logSetSpec,
  removeSetSpec,
} from "./spec";
import {
  type GymContext,
  type GymOperation,
  listByPrefix,
  MEMBER,
  optionalPort,
  readAs,
  recordsOf,
  requireOne,
  validationError,
} from "./store";
import {
  formatFinished,
  formatLogged,
  formatRemoved,
  formatToday,
  parseFinishCommand,
  parseLogCommand,
  parseUndoCommand,
} from "./telegram";

const CORRECT_ONE = "A correction replaces one set: leave count at 1.";

interface Measurement {
  readonly reps: number | null;
  readonly seconds: number | null;
}

interface MeasurementInput {
  readonly reps?: number;
  readonly seconds?: number;
}

function measurementFor(unit: MeasurementUnit, input: MeasurementInput): Measurement {
  switch (unit) {
    case "reps":
      if (input.reps === undefined) throw validationError("reps", "A reps exercise logs reps.");
      if (input.seconds !== undefined)
        throw validationError("seconds", "A reps exercise logs reps.");
      return { reps: input.reps, seconds: null };
    case "time":
      if (input.seconds === undefined)
        throw validationError("seconds", "A time exercise logs seconds.");
      if (input.reps !== undefined) throw validationError("reps", "A time exercise logs seconds.");
      return { reps: null, seconds: input.seconds };
  }
}

function exerciseIdsOf(session: Session): string[] {
  return [...new Set(session.entries.map((entry) => entry.exerciseId))];
}

function progressOf(entries: readonly SessionEntry[]) {
  return { done: entries.filter(isDone).length, total: entries.length };
}

function setIdAt(now: Date, index: number): string {
  const time = now.getTime().toString(36).padStart(9, "0");
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 6);
  return `${time}${index.toString(36)}${random}`;
}

async function writeSet(records: MiniAppRecords, set: SetLog): Promise<void> {
  await records.put({
    scope: MEMBER,
    collection: COLLECTIONS.setLogs,
    id: setLogKey(set.exerciseId, set.date, set.id),
    data: set,
  });
}

async function markLogged(records: MiniAppRecords, exercise: Exercise): Promise<void> {
  if (exercise.logged) return;
  await saveExercise(records, { ...exercise, logged: true });
}

function todayView(session: Session, state: { rest: boolean; started: boolean }) {
  const { planId, planName } = session;
  return {
    date: session.date,
    weekday: session.weekday,
    plan: planId === null ? null : { id: planId, name: planName ?? "" },
    dayLabel: session.dayLabel,
    rest: state.rest,
    sections: SECTION_KINDS.map((section) => {
      const entries = session.entries.filter((entry) => entry.section === section);
      return {
        section,
        entries: entries.map((entry) => ({ ...entry, done: isDone(entry) })),
        progress: progressOf(entries),
      };
    }),
    progress: progressOf(session.entries),
    started: state.started,
    completed: session.completed,
  };
}

export function createWorkoutOperations(clock: () => Date): GymOperation[] {
  const getToday = bindOperation(getTodaySpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const date = resolveDate(clock(), input.date);
      const found = await findSession(records, date);
      if (found !== null) return todayView(found.value, { rest: false, started: true });
      const draft = await draftSession(records, date);
      return todayView(draft.session, { rest: draft.rest, started: false });
    },
    parseTelegram: () => ({}),
    formatTelegram: formatToday,
  });

  async function loggedSet(
    records: MiniAppRecords,
    exerciseId: string | undefined,
    date: string,
    setId: string,
  ) {
    if (exerciseId === undefined) throw validationError("exercise", "Name the set's exercise.");
    const key = setLogKey(exerciseId, date, setId);
    return (await requireOne(records, MEMBER, COLLECTIONS.setLogs, key, setLogSchema)).value;
  }

  async function exerciseOf(
    records: MiniAppRecords,
    input: { readonly exerciseId?: string; readonly exercise?: string },
  ): Promise<Exercise> {
    const { exerciseId, exercise: name } = input;
    if (exerciseId !== undefined && name === undefined) {
      return (await loadExercise(records, exerciseId)).value;
    }
    if (name !== undefined && exerciseId === undefined) {
      return resolveExercise(await loadExercises(records), name);
    }
    throw validationError("exercise", "Give either exerciseId or the exercise name.");
  }

  const logSet = bindOperation(logSetSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const now = clock();
      const date = resolveDate(now, input.date);
      const exercise = await exerciseOf(records, input);
      const measurement = measurementFor(exercise.unit, input);
      const weight = input.weight ?? null;
      if (input.setId !== undefined) {
        if (input.count !== 1) throw validationError("count", CORRECT_ONE);
        const before = await loggedSet(records, exercise.id, date, input.setId);
        const set: SetLog = { ...before, ...measurement, weight };
        await writeSet(records, set);
        await ctx.audit.record({
          verb: "corrected",
          target: { kind: GYM_KINDS.set, id: setLogKey(exercise.id, date, set.id) },
          summary: {
            before: { reps: before.reps, seconds: before.seconds, weight: before.weight },
            after: { reps: set.reps, seconds: set.seconds, weight: set.weight },
          },
        });
        const { value: session } = await openSession(records, date);
        return { sets: [set], entry: entryOf(session, set.itemId) };
      }
      const { value: session, version } = await openSession(records, date);
      const firstOfDay = loggedSetsOf(session) === 0;
      const picked = entryForSet(session, exercise, input.itemId);
      const entry = { ...picked, loggedSets: picked.loggedSets + input.count };
      await writeSession(records, replaceEntry(session, entry), version);
      const sets: SetLog[] = [];
      for (let index = 0; index < input.count; index += 1) {
        const set: SetLog = {
          id: setIdAt(now, index),
          date,
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          itemId: entry.itemId,
          ...measurement,
          weight,
          loggedAt: now.toISOString(),
        };
        await writeSet(records, set);
        sets.push(set);
      }
      await markLogged(records, exercise);
      if (firstOfDay) await optionalPort(ctx, "reminders.write")?.satisfy(WORKOUT_REMINDER);
      await ctx.audit.record({
        verb: "logged",
        target: { kind: GYM_KINDS.session, id: date },
        summary: { exerciseId: exercise.id, sets: input.count },
      });
      return { sets, entry };
    },
    parseTelegram: parseLogCommand,
    formatTelegram: formatLogged,
  });

  const completeItem = bindOperation(completeItemSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const date = resolveDate(clock(), input.date);
      const { value: session, version } = await openSession(records, date);
      const entry = { ...entryOf(session, input.itemId), completed: input.completed };
      await writeSession(records, replaceEntry(session, entry), version);
      return { entry };
    },
  });

  const finishSession = bindOperation(finishSessionSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const now = clock();
      const date = resolveDate(now, input.date);
      const { value: session, version } = await openSession(records, date);
      const progress = progressOf(session.entries);
      if (session.completed) return { date, completed: true, progress };
      const finished: Session = {
        ...session,
        notes: input.notes ?? session.notes,
        completed: true,
        completedAt: now.toISOString(),
      };
      await writeSession(records, finished, version);
      await optionalPort(ctx, "reminders.write")?.satisfy(WORKOUT_REMINDER);
      await optionalPort(ctx, "events.publish")?.publish({
        name: GYM_EVENTS.sessionCompleted,
        subject: { kind: GYM_KINDS.session, id: date },
        data: { date, planId: session.planId, done: progress.done, total: progress.total },
      });
      await ctx.audit.record({
        verb: "completed",
        target: { kind: GYM_KINDS.session, id: date },
        summary: progress,
      });
      return { date, completed: true, progress };
    },
    parseTelegram: parseFinishCommand,
    formatTelegram: formatFinished,
  });

  async function latestSet(
    records: MiniAppRecords,
    session: Session,
    exerciseId: string | undefined,
  ): Promise<SetLog | null> {
    const ids = exerciseId === undefined ? exerciseIdsOf(session) : [exerciseId];
    const found: SetLog[] = [];
    for (const id of ids) {
      const prefix = daySetsPrefix(id, session.date);
      for (const record of await listByPrefix(records, MEMBER, COLLECTIONS.setLogs, prefix)) {
        const set = readAs(setLogSchema, record.data);
        if (set !== null) found.push(set);
      }
    }
    found.sort((a, b) => a.loggedAt.localeCompare(b.loggedAt) || a.id.localeCompare(b.id));
    return found.at(-1) ?? null;
  }

  const removeSet = bindOperation(removeSetSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const date = resolveDate(clock(), input.date);
      const { value: session, version } = await openSession(records, date);
      const exerciseId =
        input.exerciseId === undefined && input.exercise === undefined
          ? undefined
          : (await exerciseOf(records, input)).id;
      const set =
        input.setId === undefined
          ? await latestSet(records, session, exerciseId)
          : await loggedSet(records, exerciseId, date, input.setId);
      if (set === null) throw validationError("set", "No sets are logged for that day.");
      const picked = entryOf(session, set.itemId);
      const entry = { ...picked, loggedSets: Math.max(0, picked.loggedSets - 1) };
      await records.delete(MEMBER, COLLECTIONS.setLogs, setLogKey(set.exerciseId, date, set.id));
      await writeSession(records, replaceEntry(session, entry), version);
      await ctx.audit.record({
        verb: "removed",
        target: { kind: GYM_KINDS.set, id: setLogKey(set.exerciseId, date, set.id) },
        summary: { exerciseId: set.exerciseId },
      });
      return { set, entry };
    },
    parseTelegram: parseUndoCommand,
    formatTelegram: formatRemoved,
  });

  return [getToday, logSet, removeSet, completeItem, finishSession];
}
