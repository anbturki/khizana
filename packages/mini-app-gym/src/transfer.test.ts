import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type { z } from "zod";
import * as specs from "./spec";
import { type Caller, createFakeHost } from "./testing/fake-host";
import type {
  exerciseTransferSchema,
  machineTransferSchema,
  planTransferSchema,
} from "./transfer-model";
import * as transfers from "./transfer-spec";

const ALICE: Caller = { workspaceId: "ws-1", userId: "alice" };
const OUTSIDER: Caller = { workspaceId: "ws-2", userId: "alice" };
const START = new Date("2026-11-09T09:00:00.000Z");

const MACHINES: z.input<typeof machineTransferSchema>[] = [
  { name: "Squat rack", notes: "Bay 2" },
  { name: "Flat bench" },
];
const EXERCISES: z.input<typeof exerciseTransferSchema>[] = [
  {
    name: "Bench press",
    unit: "reps",
    muscleGroups: ["Chest", "Triceps"],
    machines: ["Flat bench"],
    howTo: "Bar to mid chest.",
    resources: [{ title: "Form guide", url: "https://example.com/bench" }],
  },
  { name: "Back squat", unit: "reps", muscleGroups: ["Legs"], machines: ["Squat rack"] },
  { name: "Plank", unit: "time" },
];
const PLANS: z.input<typeof planTransferSchema>[] = [
  {
    name: "Push pull legs",
    days: [
      {
        weekday: "monday",
        label: "Push",
        items: [
          { section: "warmup", exercise: "plank", sets: 1, seconds: 60 },
          { section: "main", exercise: "Bench press", sets: 3, reps: 8, weight: 60 },
        ],
      },
      { weekday: "sunday", label: "Rest", rest: true },
    ],
  },
];

async function loaded() {
  const host = createFakeHost(START);
  await host.run(ALICE, transfers.importMachinesSpec, { items: MACHINES });
  await host.run(ALICE, transfers.importExercisesSpec, { items: EXERCISES });
  await host.run(ALICE, transfers.importPlansSpec, { items: PLANS });
  return host;
}

describe("gym transfers", () => {
  test("a whole library and plan load in three calls and show up through the normal operations", async () => {
    const host = await loaded();
    const exercises = await host.run(ALICE, specs.listExercisesSpec, { includeArchived: false });
    expect(exercises.exercises.map((exercise) => exercise.name)).toEqual([
      "Back squat",
      "Bench press",
      "Plank",
    ]);
    const bench = exercises.exercises.find((exercise) => exercise.name === "Bench press");
    expect(bench?.muscleGroups.map((group) => group.name).sort()).toEqual(["Chest", "Triceps"]);
    const plans = await host.run(ALICE, specs.listPlansSpec, {});
    const [plan] = plans.plans;
    expect(plan).toMatchObject({ name: "Push pull legs", active: false, trainingDays: 1 });
    const view = await host.run(ALICE, specs.getPlanSpec, { planId: plan?.id ?? "" });
    const monday = view.plan.days.find((day) => day.weekday === "monday");
    expect(monday?.sections.find((section) => section.section === "main")?.items[0]).toMatchObject({
      exerciseName: "Bench press",
      target: { sets: 3, reps: 8, weight: 60 },
    });
  });

  test("importing the same file again changes nothing", async () => {
    const host = await loaded();
    const machines = await host.run(ALICE, transfers.importMachinesSpec, { items: MACHINES });
    const exercises = await host.run(ALICE, transfers.importExercisesSpec, { items: EXERCISES });
    const plans = await host.run(ALICE, transfers.importPlansSpec, { items: PLANS });
    expect(machines).toEqual({ created: 0, updated: 0, unchanged: 2 });
    expect(exercises).toEqual({ created: 0, updated: 0, unchanged: 3 });
    expect(plans).toEqual({ created: 0, updated: 0, unchanged: 1 });
  });

  test("an export is accepted by the import in another workspace and is equal there", async () => {
    const host = await loaded();
    const machines = await host.run(ALICE, transfers.exportMachinesSpec, {});
    const exercises = await host.run(ALICE, transfers.exportExercisesSpec, {});
    const plans = await host.run(ALICE, transfers.exportPlansSpec, {});
    await host.run(OUTSIDER, transfers.importMachinesSpec, { items: machines.items });
    await host.run(OUTSIDER, transfers.importExercisesSpec, { items: exercises.items });
    await host.run(OUTSIDER, transfers.importPlansSpec, { items: plans.items });
    expect(await host.run(OUTSIDER, transfers.exportMachinesSpec, {})).toEqual(machines);
    expect(await host.run(OUTSIDER, transfers.exportExercisesSpec, {})).toEqual(exercises);
    expect(await host.run(OUTSIDER, transfers.exportPlansSpec, {})).toEqual(plans);
  });

  test("a changed plan keeps its id, its active state and the ids of items that stayed", async () => {
    const host = await loaded();
    const [before] = (await host.run(ALICE, specs.listPlansSpec, {})).plans;
    const planId = before?.id ?? "";
    await host.run(ALICE, specs.setActivePlanSpec, { planId });
    const first = await host.run(ALICE, specs.getPlanSpec, { planId });
    const kept = first.plan.days
      .flatMap((day) => day.sections.flatMap((section) => section.items))
      .find((item) => item.exerciseName === "Bench press");
    const changed: z.input<typeof planTransferSchema>[] = [
      {
        name: "Push pull legs",
        days: [
          {
            weekday: "monday",
            label: "Push heavy",
            items: [{ section: "main", exercise: "Bench press", sets: 5, reps: 5, weight: 80 }],
          },
        ],
      },
    ];
    const outcome = await host.run(ALICE, transfers.importPlansSpec, { items: changed });
    expect(outcome).toEqual({ created: 0, updated: 1, unchanged: 0 });
    const after = await host.run(ALICE, specs.getPlanSpec, { planId });
    expect(after.plan.active).toBe(true);
    const bench = after.plan.days
      .flatMap((day) => day.sections.flatMap((section) => section.items))
      .find((item) => item.exerciseName === "Bench press");
    expect(bench).toMatchObject({ id: kept?.id, target: { sets: 5, reps: 5, weight: 80 } });
    expect(after.plan.days).toHaveLength(1);
  });

  test("one bad plan item stores nothing from the whole file", async () => {
    const host = await loaded();
    const items: z.input<typeof planTransferSchema>[] = [
      { name: "Fresh plan", days: [{ weekday: "monday", items: [] }] },
      {
        name: "Bad plan",
        days: [
          {
            weekday: "tuesday",
            items: [
              { section: "main", exercise: "Missing lift", sets: 3, reps: 8 },
              { section: "main", exercise: "Plank", sets: 1, reps: 10 },
            ],
          },
        ],
      },
    ];
    const attempt = host.run(ALICE, transfers.importPlansSpec, { items });
    await expect(attempt).rejects.toBeInstanceOf(UnprocessableError);
    await expect(attempt).rejects.toMatchObject({
      issues: [
        { path: "items.1.days.0.items.0.exercise" },
        { path: "items.1.days.0.items.1.seconds" },
      ],
    });
    const plans = await host.run(ALICE, specs.listPlansSpec, {});
    expect(plans.plans.map((plan) => plan.name)).toEqual(["Push pull legs"]);
  });

  test("a name twice in one file, or a misspelled field, is refused", async () => {
    const host = createFakeHost(START);
    const twice = host.run(ALICE, transfers.importMachinesSpec, {
      items: [{ name: "Rack" }, { name: "rack " }],
    });
    await expect(twice).rejects.toBeInstanceOf(UnprocessableError);
    const typo = host.runRaw(ALICE, transfers.importExercisesSpec, {
      items: [{ name: "Plank", unit: "time", muscle_groups: ["Core"] }],
    });
    await expect(typo).rejects.toThrow();
  });

  test("an import into one workspace never shows in another", async () => {
    const host = await loaded();
    const other = await host.run(OUTSIDER, transfers.exportExercisesSpec, {});
    expect(other.items).toEqual([]);
  });
});

describe("gym deletes", () => {
  test("a muscle group or machine on an exercise cannot be deleted until it is removed", async () => {
    const host = await loaded();
    const { muscleGroups } = await host.run(ALICE, specs.listMuscleGroupsSpec, {});
    const legs = muscleGroups.find((group) => group.name === "Legs");
    const attempt = host.run(ALICE, specs.deleteMuscleGroupSpec, {
      muscleGroupId: legs?.id ?? "",
      confirm: true,
    });
    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    await host.run(ALICE, specs.saveExerciseSpec, {
      exerciseId: (await exerciseId(host, "Back squat")) ?? "",
      name: "Back squat",
      unit: "reps",
      muscleGroups: [],
      machines: [],
    });
    const deleted = await host.run(ALICE, specs.deleteMuscleGroupSpec, {
      muscleGroupId: legs?.id ?? "",
      confirm: true,
    });
    expect(deleted).toEqual({ deleted: true });

    const { machines } = await host.run(ALICE, specs.listMachinesSpec, {});
    const bench = machines.find((machine) => machine.name === "Flat bench");
    const blocked = host.run(ALICE, specs.deleteMachineSpec, {
      machineId: bench?.id ?? "",
      confirm: true,
    });
    await expect(blocked).rejects.toBeInstanceOf(ConflictError);
  });

  test("a day can be removed from a plan and a missing day is not found", async () => {
    const host = await loaded();
    const [plan] = (await host.run(ALICE, specs.listPlansSpec, {})).plans;
    const planId = plan?.id ?? "";
    const removed = await host.run(ALICE, specs.removeDaySpec, {
      planId,
      weekday: "monday",
      confirm: true,
    });
    expect(removed.plan.days.map((day) => day.weekday)).toEqual(["sunday"]);
    const again = host.run(ALICE, specs.removeDaySpec, {
      planId,
      weekday: "monday",
      confirm: true,
    });
    await expect(again).rejects.toBeInstanceOf(NotFoundError);
  });
});

async function exerciseId(host: Awaited<ReturnType<typeof loaded>>, name: string) {
  const { exercises } = await host.run(ALICE, specs.listExercisesSpec, { includeArchived: true });
  return exercises.find((exercise) => exercise.name === name)?.id;
}
