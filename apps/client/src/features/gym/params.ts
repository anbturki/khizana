import {
  GYM_LIMITS,
  idSchema,
  SECTION_KINDS,
  type SectionKind,
  WEEKDAYS,
  type Weekday,
} from "@khizana/mini-app-gym";
import { SECTION } from "./closed-sets";

export const GYM_VIEW = {
  today: "today",
  week: "week",
  library: "library",
  planner: "planner",
} as const;
export type GymView = (typeof GYM_VIEW)[keyof typeof GYM_VIEW];
export const GYM_VIEWS: readonly GymView[] = Object.values(GYM_VIEW);

export const LIBRARY_KIND = {
  exercises: "exercises",
  machines: "machines",
  muscleGroups: "muscle-groups",
} as const;
export type LibraryKind = (typeof LIBRARY_KIND)[keyof typeof LIBRARY_KIND];
export const LIBRARY_KINDS: readonly LibraryKind[] = Object.values(LIBRARY_KIND);

/** Every query parameter the Gym pages read; nothing else in the app spells one. */
export const GYM_PARAMS = {
  view: "view",
  kind: "kind",
  search: "q",
  group: "group",
  archived: "archived",
  plan: "plan",
  day: "day",
  section: "section",
  item: "item",
  exercise: "exercise",
  exerciseForm: "exercise-form",
} as const;
export type GymParam = (typeof GYM_PARAMS)[keyof typeof GYM_PARAMS];

const DEFAULT_VIEW: GymView = GYM_VIEW.today;
const DEFAULT_KIND: LibraryKind = LIBRARY_KIND.exercises;
const DEFAULT_SECTION: SectionKind = SECTION.main;
/** `?exercise-form` with no value opens the form empty; an exercise id opens it on that exercise. */
export const NEW_EXERCISE = "";

function oneOf<T extends string>(set: readonly T[], value: string | null): T | null {
  return set.find((member) => member === value) ?? null;
}

export function readView(params: URLSearchParams): GymView {
  return oneOf(GYM_VIEWS, params.get(GYM_PARAMS.view)) ?? DEFAULT_VIEW;
}

export function readLibraryKind(params: URLSearchParams): LibraryKind {
  return oneOf(LIBRARY_KINDS, params.get(GYM_PARAMS.kind)) ?? DEFAULT_KIND;
}

export function readWeekday(params: URLSearchParams): Weekday | null {
  return oneOf(WEEKDAYS, params.get(GYM_PARAMS.day));
}

export function readSection(params: URLSearchParams): SectionKind {
  return oneOf(SECTION_KINDS, params.get(GYM_PARAMS.section)) ?? DEFAULT_SECTION;
}

/** A record id from the URL, or null when absent or not shaped like one. */
export function readId(params: URLSearchParams, param: GymParam): string | null {
  const parsed = idSchema.safeParse(params.get(param));
  return parsed.success ? parsed.data : null;
}

export function readSearch(params: URLSearchParams): string {
  return (params.get(GYM_PARAMS.search) ?? "").slice(0, GYM_LIMITS.nameMax);
}

export function readFlag(params: URLSearchParams, param: GymParam): boolean {
  return params.has(param);
}

/** The exercise being edited, null for a new one. */
export interface ExerciseFormTarget {
  readonly exerciseId: string | null;
}

/** What `?exercise-form` asks for; null when it is absent or holds something else. */
export function readExerciseForm(params: URLSearchParams): ExerciseFormTarget | null {
  const value = params.get(GYM_PARAMS.exerciseForm);
  if (value === null) return null;
  if (value === NEW_EXERCISE) return { exerciseId: null };
  const exerciseId = readId(params, GYM_PARAMS.exerciseForm);
  if (exerciseId === null) return null;
  return { exerciseId };
}

export type GymLinkParams = Partial<Record<GymParam, string>>;

/** A link to one Gym view; today with nothing else is the bare page. */
export function gymHref(base: string, view: GymView, extra: GymLinkParams = {}): string {
  const params = new URLSearchParams();
  if (view !== DEFAULT_VIEW) params.set(GYM_PARAMS.view, view);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  if (query === "") return base;
  return `${base}?${query}`;
}
