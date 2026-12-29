import type { Exercise } from "./model";
import { validationError } from "./store";

export const MAX_NAME_LISTED = 8;

function normalised(text: string): string {
  return text.trim().toLowerCase().replaceAll(/\s+/g, " ");
}

/** An exact name wins; otherwise the one exercise whose name starts with the text. Archived exercises are not matched. */
export function resolveExercise(exercises: readonly Exercise[], query: string): Exercise {
  const wanted = normalised(query);
  const active = exercises.filter((exercise) => !exercise.archived);
  const exact = active.find((exercise) => normalised(exercise.name) === wanted);
  if (exact !== undefined) return exact;
  const matches = active.filter((exercise) => normalised(exercise.name).startsWith(wanted));
  const [only, ...rest] = matches;
  if (only === undefined) {
    throw validationError("exercise", `No exercise matches "${query}".`);
  }
  if (rest.length === 0) return only;
  const listed = matches.slice(0, MAX_NAME_LISTED).map((exercise) => exercise.name);
  const more = matches.length > MAX_NAME_LISTED ? ", and more" : "";
  throw validationError(
    "exercise",
    `"${query}" matches ${matches.length} exercises: ${listed.join(", ")}${more}. Type more of the name.`,
  );
}
