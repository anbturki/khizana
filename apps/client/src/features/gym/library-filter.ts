export interface FilterableExercise {
  readonly name: string;
  readonly archived: boolean;
  readonly muscleGroups: readonly { readonly id: string; readonly name: string }[];
}

export interface ExerciseFilter {
  readonly text: string;
  readonly muscleGroupId: string | null;
  readonly showArchived: boolean;
}

function matchesText(exercise: FilterableExercise, needle: string): boolean {
  if (needle === "") return true;
  if (exercise.name.toLowerCase().includes(needle)) return true;
  return exercise.muscleGroups.some((group) => group.name.toLowerCase().includes(needle));
}

/** The exercises a library search shows: name or muscle group text, one group, archived only on request. */
export function filterExercises<E extends FilterableExercise>(
  exercises: readonly E[],
  filter: ExerciseFilter,
): E[] {
  const needle = filter.text.trim().toLowerCase();
  return exercises.filter((exercise) => {
    if (exercise.archived && !filter.showArchived) return false;
    const inGroup =
      filter.muscleGroupId === null ||
      exercise.muscleGroups.some((group) => group.id === filter.muscleGroupId);
    return inGroup && matchesText(exercise, needle);
  });
}

/** Whether `name` is already in the list, ignoring case and surrounding space. */
export function hasName(names: readonly string[], name: string): boolean {
  const wanted = name.trim().toLowerCase();
  return names.some((candidate) => candidate.trim().toLowerCase() === wanted);
}

interface TaggedExercise {
  readonly id: string;
  readonly muscleGroups: readonly { readonly name: string }[];
}

/** The muscle group names a set of exercises works, each once, in the order they first appear. */
export function muscleGroupNames(
  exerciseIds: readonly string[],
  exercises: readonly TaggedExercise[],
): string[] {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const names = exerciseIds.flatMap(
    (id) => byId.get(id)?.muscleGroups.map((group) => group.name) ?? [],
  );
  return [...new Set(names)];
}
