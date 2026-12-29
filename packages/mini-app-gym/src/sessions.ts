import { NotFoundError } from "@anbase/errors";
import type { MiniAppRecords } from "@khizana/host-sdk";
import { loadExercises } from "./library";
import {
  COLLECTIONS,
  type Day,
  type Exercise,
  type Plan,
  type SectionKind,
  type Session,
  type SessionEntry,
  sessionSchema,
  weekdayOf,
} from "./model";
import { activePlan, sortItems } from "./plans";
import { findOne, MEMBER, newId, validationError } from "./store";

const DAY_MS = 86_400_000;
const MAX_DAYS_FROM_SERVER = 1;
const AD_HOC_SECTION: SectionKind = "main";

interface PlannedDay {
  readonly plan: Plan | null;
  readonly day: Day | null;
}

export function serverDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** The member's local date is never more than a day from UTC, whatever their time zone. */
export function resolveDate(now: Date, requested: string | undefined): string {
  const today = serverDate(now);
  if (requested === undefined) return today;
  const days = Math.abs(Date.parse(requested) - Date.parse(today)) / DAY_MS;
  if (days > MAX_DAYS_FROM_SERVER) {
    throw validationError("date", "The date must be today in the member's time zone.");
  }
  return requested;
}

async function plannedDay(records: MiniAppRecords, date: string): Promise<PlannedDay> {
  const plan = await activePlan(records);
  const weekday = weekdayOf(date);
  const day = plan?.days.find((candidate) => candidate.weekday === weekday) ?? null;
  return { plan, day };
}

function entriesOf(day: Day | null, exercises: readonly Exercise[]): SessionEntry[] {
  if (day === null || day.rest) return [];
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  return sortItems(day.items).flatMap((item) => {
    const exercise = byId.get(item.exerciseId);
    if (exercise === undefined) return [];
    return [
      {
        itemId: item.id,
        section: item.section,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        unit: exercise.unit,
        order: item.order,
        target: item.target,
        loggedSets: 0,
        completed: false,
      },
    ];
  });
}

export async function draftSession(
  records: MiniAppRecords,
  date: string,
): Promise<{ session: Session; rest: boolean }> {
  const [{ plan, day }, exercises] = await Promise.all([
    plannedDay(records, date),
    loadExercises(records),
  ]);
  const session: Session = {
    date,
    weekday: weekdayOf(date),
    planId: plan?.id ?? null,
    planName: plan?.name ?? null,
    dayLabel: day?.label ?? "",
    entries: entriesOf(day, exercises),
    notes: "",
    completed: false,
    completedAt: null,
  };
  return { session, rest: day?.rest ?? false };
}

export async function findSession(records: MiniAppRecords, date: string) {
  return findOne(records, MEMBER, COLLECTIONS.sessions, date, sessionSchema);
}

export async function openSession(records: MiniAppRecords, date: string) {
  const found = await findSession(records, date);
  if (found !== null) return found;
  const { session } = await draftSession(records, date);
  return { value: session, version: 0 };
}

export async function writeSession(
  records: MiniAppRecords,
  session: Session,
  expectedVersion: number,
): Promise<void> {
  await records.put({
    scope: MEMBER,
    collection: COLLECTIONS.sessions,
    id: session.date,
    data: session,
    expectedVersion,
  });
}

export function isDone(entry: SessionEntry): boolean {
  if (entry.completed) return true;
  return entry.target !== null && entry.loggedSets >= entry.target.sets;
}

export function loggedSetsOf(session: Session): number {
  return session.entries.reduce((sum, entry) => sum + entry.loggedSets, 0);
}

export function replaceEntry(session: Session, entry: SessionEntry): Session {
  const known = session.entries.some((candidate) => candidate.itemId === entry.itemId);
  const entries = known
    ? session.entries.map((candidate) => (candidate.itemId === entry.itemId ? entry : candidate))
    : [...session.entries, entry];
  return { ...session, entries };
}

/** The item a set belongs to: the one named, else the first open item for the exercise, else a new one. */
export function entryForSet(
  session: Session,
  exercise: Exercise,
  itemId: string | undefined,
): SessionEntry {
  const forExercise = session.entries.filter((entry) => entry.exerciseId === exercise.id);
  if (itemId !== undefined) {
    const named = forExercise.find((entry) => entry.itemId === itemId);
    if (named === undefined) throw new NotFoundError();
    return named;
  }
  const open = forExercise.find((entry) => !isDone(entry)) ?? forExercise[0];
  if (open !== undefined) return open;
  const order = session.entries.reduce((highest, entry) => Math.max(highest, entry.order + 1), 0);
  return {
    itemId: newId(),
    section: AD_HOC_SECTION,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    unit: exercise.unit,
    order,
    target: null,
    loggedSets: 0,
    completed: false,
  };
}

export function entryOf(session: Session, itemId: string): SessionEntry {
  const entry = session.entries.find((candidate) => candidate.itemId === itemId);
  if (entry === undefined) throw new NotFoundError();
  return entry;
}
