import type { MeasurementUnit } from "@khizana/mini-app-gym";
import { UNIT } from "./closed-sets";
import { hasName } from "./library-filter";
import type { ResourceLink } from "./resource-link";

export interface ExerciseDraft {
  readonly name: string;
  readonly unit: MeasurementUnit;
  readonly muscleGroups: readonly string[];
  readonly machines: readonly string[];
  readonly equipment: string;
  readonly howTo: string;
  /** Links to add once the exercise is saved; an existing exercise edits its links in place. */
  readonly links: readonly ResourceLink[];
}

interface SavedExercise {
  readonly name: string;
  readonly unit: MeasurementUnit;
  readonly muscleGroups: readonly { readonly name: string }[];
  readonly machines: readonly { readonly name: string }[];
  readonly equipment: string;
  readonly howTo: string;
}

export const EMPTY_DRAFT: ExerciseDraft = {
  name: "",
  unit: UNIT.reps,
  muscleGroups: [],
  machines: [],
  equipment: "",
  howTo: "",
  links: [],
};

export function draftOf(exercise: SavedExercise): ExerciseDraft {
  return {
    name: exercise.name,
    unit: exercise.unit,
    muscleGroups: exercise.muscleGroups.map((group) => group.name),
    machines: exercise.machines.map((machine) => machine.name),
    equipment: exercise.equipment,
    howTo: exercise.howTo,
    links: [],
  };
}

/** Adds a typed tag once, ignoring case; a blank one changes nothing. */
export function addTag(tags: readonly string[], name: string): readonly string[] {
  const trimmed = name.trim();
  if (trimmed === "" || hasName(tags, trimmed)) return tags;
  return [...tags, trimmed];
}

export function toggleTag(tags: readonly string[], name: string): readonly string[] {
  if (!hasName(tags, name)) return [...tags, name];
  return tags.filter((tag) => tag.trim().toLowerCase() !== name.trim().toLowerCase());
}

/** Every tag to offer as a chip: the library's, then any typed here that it does not have yet. */
export function tagOptions(library: readonly string[], selected: readonly string[]): string[] {
  return [...library, ...selected.filter((tag) => !hasName(library, tag))];
}
