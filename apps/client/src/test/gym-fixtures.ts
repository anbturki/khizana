import { json, type StubbedCall, stubFetch } from "./fetch-stub";

export const PLAN_ID = "aaaaaaaaaaaaaaaa";
export const BENCH_ID = "bbbbbbbbbbbbbbbb";
export const PLANK_ID = "cccccccccccccccc";
export const CHEST_ID = "dddddddddddddddd";
export const BENCH_ITEM = "1111111111111111";
export const PLANK_ITEM = "2222222222222222";

const CHEST = { id: CHEST_ID, name: "Chest" };

export const BENCH = {
  id: BENCH_ID,
  name: "Bench press",
  unit: "reps",
  archived: false,
  muscleGroups: [CHEST],
  machines: [],
};
export const PLANK = { ...BENCH, id: PLANK_ID, name: "Plank", unit: "time", muscleGroups: [] };

const progress = (done: number, total: number) => ({ done, total });

function entry(itemId: string, exercise: typeof BENCH, section: string, target: object) {
  return {
    itemId,
    section,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    unit: exercise.unit,
    order: 0,
    target,
    loggedSets: 0,
    completed: false,
    done: false,
  };
}

export function todayWith(date: string) {
  return {
    date,
    weekday: "monday",
    plan: { id: PLAN_ID, name: "Push Pull Legs" },
    dayLabel: "Push",
    rest: false,
    sections: [
      { section: "warmup", entries: [], progress: progress(0, 0) },
      {
        section: "main",
        entries: [
          entry(BENCH_ITEM, BENCH, "main", { sets: 3, reps: 8, seconds: null, weight: 60 }),
        ],
        progress: progress(0, 1),
      },
      {
        section: "cooldown",
        entries: [
          entry(PLANK_ITEM, PLANK, "cooldown", { sets: 2, reps: null, seconds: 30, weight: null }),
        ],
        progress: progress(0, 1),
      },
    ],
    progress: progress(0, 2),
    started: false,
    completed: false,
  };
}

export function emptyToday(date: string) {
  return {
    date,
    weekday: "monday",
    plan: null,
    dayLabel: "",
    rest: false,
    sections: [],
    progress: progress(0, 0),
    started: false,
    completed: false,
  };
}

export interface GymBackend {
  readonly today?: (date: string) => object;
  readonly plans?: readonly object[];
  readonly exercises?: readonly object[];
  readonly writes?: (call: StubbedCall) => object;
}

const routeOf = (url: string) => new URL(url).pathname.split("/apps/gym")[1] ?? "";

/** Answers the Gym operations with fixtures; every write answers with what `writes` returns. */
export function stubGym(backend: GymBackend = {}): StubbedCall[] {
  return stubFetch((call) => {
    const url = new URL(call.url);
    const route = routeOf(call.url);
    if (call.method !== "GET") return json(backend.writes?.(call) ?? {});
    if (route === "/today") {
      const date = url.searchParams.get("date") ?? "2026-11-09";
      return json((backend.today ?? emptyToday)(date));
    }
    if (route === "/plans") return json({ plans: backend.plans ?? [] });
    if (route === "/exercises") return json({ exercises: backend.exercises ?? [] });
    if (route === "/muscle_groups") return json({ muscleGroups: [CHEST] });
    if (route === "/machines") return json({ machines: [] });
    if (route === "/history") return json({ sessions: [] });
    return json({ object: "list", data: [], hasMore: false, nextCursor: null });
  });
}

export const ACTIVE_PLAN = { id: PLAN_ID, name: "Push Pull Legs", active: true, trainingDays: 3 };
