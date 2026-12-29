import type { z } from "zod";
import type { finishSessionSpec, getTodaySpec, logSetSpec, removeSetSpec } from "./spec";

type Today = z.infer<typeof getTodaySpec.output>;
type Logged = z.infer<typeof logSetSpec.output>;
type Finished = z.infer<typeof finishSessionSpec.output>;
type Removed = z.infer<typeof removeSetSpec.output>;

const NUMBER = /^\d+(\.\d+)?$/;
const SECONDS = /^(\d+)s$/;
const MAX_NUMBERS = 3;
/** An empty name fails the operation's schema, which is how unreadable text gets the usage reply. */
const UNREADABLE = { exercise: "" };

function splitTrailingNumbers(tokens: readonly string[]) {
  let start = tokens.length;
  while (start > 0) {
    const token = tokens[start - 1] ?? "";
    if (!NUMBER.test(token) && !SECONDS.test(token)) break;
    start -= 1;
  }
  return { name: tokens.slice(0, start).join(" "), numbers: tokens.slice(start) };
}

function secondsOf(token: string | undefined): number | null {
  const match = SECONDS.exec(token ?? "");
  return match === null ? null : Number(match[1]);
}

function measurementsOf(numbers: readonly string[]) {
  const [first, second, third] = numbers;
  const seconds = secondsOf(first);
  if (seconds !== null)
    return { seconds, count: second === undefined ? undefined : Number(second) };
  if (numbers.length === 1) return { reps: Number(first) };
  if (numbers.length === 2) return { weight: Number(first), reps: Number(second) };
  return { weight: Number(first), reps: Number(second), count: Number(third) };
}

/** `bench 60 8 3`, `pushup 12`, `plank 45s 3`: an exercise name, then weight, reps and sets, or seconds and sets. */
export function parseLogCommand(text: string): unknown {
  const { name, numbers } = splitTrailingNumbers(text.trim().split(/\s+/));
  if (name === "" || numbers.length === 0 || numbers.length > MAX_NUMBERS) return UNREADABLE;
  return { exercise: name, ...measurementsOf(numbers) };
}

export function parseFinishCommand(text: string): unknown {
  const notes = text.trim();
  return notes === "" ? {} : { notes };
}

function capitalised(word: string): string {
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

export function formatToday(today: Today): string {
  if (today.plan === null) return "No active plan yet. Set one up in Khizana.";
  const title = today.dayLabel === "" ? today.plan.name : today.dayLabel;
  if (today.rest) return `${title}: rest day.`;
  const lines = today.sections
    .filter((section) => section.entries.length > 0)
    .map((section) => {
      const names = section.entries.map((entry) =>
        entry.done ? `${entry.exerciseName} (done)` : entry.exerciseName,
      );
      return `${capitalised(section.section)}: ${names.join(", ")}`;
    });
  if (lines.length === 0) return `${title}: nothing planned.`;
  return [title, ...lines].join("\n");
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function setSummary(logged: Logged): string {
  const [first] = logged.sets;
  const count = plural(logged.sets.length, "set");
  if (first === undefined) return count;
  if (first.seconds !== null) return `${count} of ${first.seconds}s`;
  const weight = first.weight === null ? "" : ` at ${first.weight}`;
  return `${count} of ${first.reps}${weight}`;
}

export function formatLogged(logged: Logged): string {
  const { entry } = logged;
  const progress =
    entry.target === null
      ? `${plural(entry.loggedSets, "set")} logged.`
      : `${entry.loggedSets} of ${plural(entry.target.sets, "set")} done.`;
  return `Logged ${entry.exerciseName}: ${setSummary(logged)}. ${progress}`;
}

export function formatFinished(finished: Finished): string {
  const { done, total } = finished.progress;
  return `Workout finished. ${done} of ${plural(total, "item")} done.`;
}

export function parseUndoCommand(text: string): unknown {
  const name = text.trim();
  return name === "" ? {} : { exercise: name };
}

export function formatRemoved(removed: Removed): string {
  const { set, entry } = removed;
  const was = set.seconds === null ? `${set.reps}` : `${set.seconds}s`;
  return `Removed a set of ${entry.exerciseName} (${was}). ${plural(entry.loggedSets, "set")} logged.`;
}
