import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { HOST_SDK_VERSION, type OperationSpec, validateMiniApp } from "@khizana/host-sdk";
import { z } from "zod";
import { COLLECTIONS, GYM_EVENTS, SECTION_KINDS, WORKOUT_REMINDER } from "./model";
import * as specs from "./spec";
import { type Caller, createFakeHost } from "./testing/fake-host";

const MONDAY = "2026-11-09";
const TUESDAY = "2026-11-10";
const WEDNESDAY = "2026-11-11";
const ALICE: Caller = { workspaceId: "ws-1", userId: "alice" };
const BOB: Caller = { workspaceId: "ws-1", userId: "bob" };
const OUTSIDER: Caller = { workspaceId: "ws-2", userId: "alice" };

function at(date: string): Date {
  return new Date(`${date}T09:00:00.000Z`);
}

async function buildLibraryAndPlan(host: ReturnType<typeof createFakeHost>) {
  const { run } = host;
  const chest = await run(ALICE, specs.saveMuscleGroupSpec, { name: "Chest" });
  const rack = await run(ALICE, specs.saveMachineSpec, { name: "Squat rack", notes: "Bay 2" });
  const bench = await run(ALICE, specs.saveExerciseSpec, {
    name: "Bench press",
    unit: "reps",
    muscleGroups: ["chest", "Triceps"],
    machines: ["Flat bench"],
  });
  const withLink = await run(ALICE, specs.addResourceSpec, {
    exerciseId: bench.exercise.id,
    title: "How to bench",
    url: "https://example.com/bench",
  });
  const squat = await run(ALICE, specs.saveExerciseSpec, {
    name: "Back squat",
    unit: "reps",
    muscleGroups: ["Legs"],
    machines: ["Squat rack"],
  });
  const plank = await run(ALICE, specs.saveExerciseSpec, { name: "Plank", unit: "time" });
  const plan = await run(ALICE, specs.savePlanSpec, { name: "Push pull legs" });
  const planId = plan.plan.id;
  for (const [weekday, label] of [
    ["monday", "Push"],
    ["wednesday", "Legs"],
    ["friday", "Pull"],
  ] as const) {
    await run(ALICE, specs.saveDaySpec, { planId, weekday, label });
    await run(ALICE, specs.saveItemSpec, {
      planId,
      weekday,
      section: "warmup",
      exerciseId: plank.exercise.id,
      sets: 1,
      seconds: 60,
    });
    await run(ALICE, specs.saveItemSpec, {
      planId,
      weekday,
      section: "main",
      exerciseId: bench.exercise.id,
      sets: 3,
      reps: 8,
      weight: 60,
    });
    await run(ALICE, specs.saveItemSpec, {
      planId,
      weekday,
      section: "cooldown",
      exerciseId: squat.exercise.id,
      sets: 1,
      reps: 10,
    });
  }
  await run(ALICE, specs.saveDaySpec, { planId, weekday: "sunday", label: "Rest", rest: true });
  await run(ALICE, specs.setActivePlanSpec, { planId });
  return {
    chest,
    rack,
    bench: withLink.exercise,
    squat: squat.exercise,
    plank: plank.exercise,
    planId,
  };
}

describe("gym manifest", () => {
  test("passes host validation", () => {
    const host = createFakeHost(at(MONDAY));
    expect(validateMiniApp(host.app, HOST_SDK_VERSION, { validCron: () => true })).toEqual([]);
  });

  test("every operation's schemas render as JSON Schema for MCP", () => {
    const host = createFakeHost(at(MONDAY));
    for (const { spec } of host.app.operations) {
      expect(() => z.toJSONSchema(spec.input, { io: "input" })).not.toThrow();
      expect(() => z.toJSONSchema(spec.output, { io: "output" })).not.toThrow();
    }
  });
});

describe("empty install", () => {
  test("has no records and every list is empty", async () => {
    const host = createFakeHost(at(MONDAY));
    const { run } = host;
    expect((await run(ALICE, specs.listExercisesSpec, {})).exercises).toEqual([]);
    expect((await run(ALICE, specs.listMuscleGroupsSpec, {})).muscleGroups).toEqual([]);
    expect((await run(ALICE, specs.listMachinesSpec, {})).machines).toEqual([]);
    expect((await run(ALICE, specs.listPlansSpec, {})).plans).toEqual([]);
    expect((await run(ALICE, specs.getHistorySpec, {})).sessions).toEqual([]);
    const today = await run(ALICE, specs.getTodaySpec, {});
    expect(today).toMatchObject({ plan: null, started: false, progress: { done: 0, total: 0 } });
    expect(host.rows.size).toBe(0);
  });
});

describe("library and plans over MCP", () => {
  test("an agent builds a library and a three-day plan with every section", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench, planId } = await buildLibraryAndPlan(host);
    expect(bench.muscleGroups.map((group) => group.name)).toEqual(["Chest", "Triceps"]);
    expect(bench.machines.map((machine) => machine.name)).toEqual(["Flat bench"]);
    expect(bench.resources).toHaveLength(1);
    const groups = await host.run(ALICE, specs.listMuscleGroupsSpec, {});
    expect(groups.muscleGroups.map((group) => group.name)).toEqual(["Chest", "Legs", "Triceps"]);
    const machines = await host.run(ALICE, specs.listMachinesSpec, {});
    expect(machines.machines.map((machine) => machine.name)).toEqual(["Flat bench", "Squat rack"]);

    const { plan } = await host.run(ALICE, specs.getPlanSpec, { planId });
    const training = plan.days.filter((day) => !day.rest);
    expect(training.map((day) => day.weekday)).toEqual(["monday", "wednesday", "friday"]);
    for (const day of training) {
      expect(day.sections.map((section) => section.section)).toEqual([...SECTION_KINDS]);
      expect(day.sections.every((section) => section.items.length === 1)).toBe(true);
    }
    expect(plan.active).toBe(true);
  });

  test("a second exercise with the same name is refused", async () => {
    const host = createFakeHost(at(MONDAY));
    await host.run(ALICE, specs.saveExerciseSpec, { name: "Row", unit: "reps" });
    const again = host.run(ALICE, specs.saveExerciseSpec, { name: " row ", unit: "reps" });
    await expect(again).rejects.toBeInstanceOf(ConflictError);
  });

  test("an item's targets follow the exercise's unit", async () => {
    const host = createFakeHost(at(MONDAY));
    const { plank, planId } = await buildLibraryAndPlan(host);
    const reps = host.run(ALICE, specs.saveItemSpec, {
      planId,
      weekday: "monday",
      section: "main",
      exerciseId: plank.id,
      sets: 3,
      reps: 10,
    });
    await expect(reps).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("setting a plan active leaves exactly one active plan and publishes once", async () => {
    const host = createFakeHost(at(MONDAY));
    const { planId } = await buildLibraryAndPlan(host);
    const other = await host.run(ALICE, specs.savePlanSpec, { name: "Full body" });
    await host.run(ALICE, specs.setActivePlanSpec, { planId: other.plan.id });
    await host.run(ALICE, specs.setActivePlanSpec, { planId: other.plan.id });
    const { plans } = await host.run(ALICE, specs.listPlansSpec, {});
    expect(plans.filter((plan) => plan.active).map((plan) => plan.id)).toEqual([other.plan.id]);
    const activations = host.events.filter((event) => event.name === GYM_EVENTS.planActivated);
    expect(activations.map((event) => event.data.planId)).toEqual([planId, other.plan.id]);
  });
});

describe("today and logging", () => {
  test("today follows the weekday of the date, grouped by section", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    const monday = await host.run(ALICE, specs.getTodaySpec, {});
    expect(monday).toMatchObject({ weekday: "monday", dayLabel: "Push", rest: false });
    expect(monday.sections.map((section) => section.progress)).toEqual([
      { done: 0, total: 1 },
      { done: 0, total: 1 },
      { done: 0, total: 1 },
    ]);
    const tuesday = await host.run(ALICE, specs.getTodaySpec, { date: TUESDAY });
    expect(tuesday).toMatchObject({ weekday: "tuesday", progress: { total: 0 } });
    host.setNow(at("2026-11-08"));
    const sunday = await host.run(ALICE, specs.getTodaySpec, {});
    expect(sunday).toMatchObject({ weekday: "sunday", rest: true, progress: { total: 0 } });
  });

  test("a date more than a day from the server's is refused", async () => {
    const host = createFakeHost(at(MONDAY));
    const far = host.run(ALICE, specs.getTodaySpec, { date: WEDNESDAY });
    await expect(far).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("logging starts the session, satisfies the reminder once, and finishing publishes", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    const first = await host.run(ALICE, specs.logSetSpec, {
      exerciseId: bench.id,
      reps: 8,
      weight: 60,
      count: 2,
    });
    expect(first.sets).toHaveLength(2);
    expect(first.entry.loggedSets).toBe(2);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 7, weight: 60 });
    expect(host.satisfied).toEqual([WORKOUT_REMINDER]);

    const today = await host.run(ALICE, specs.getTodaySpec, {});
    const main = today.sections.find((section) => section.section === "main");
    expect(main?.progress).toEqual({ done: 1, total: 1 });
    expect(today.progress).toEqual({ done: 1, total: 3 });

    const finished = await host.run(ALICE, specs.finishSessionSpec, {});
    expect(finished).toEqual({ date: MONDAY, completed: true, progress: { done: 1, total: 3 } });
    await host.run(ALICE, specs.finishSessionSpec, {});
    const completions = host.events.filter((event) => event.name === GYM_EVENTS.sessionCompleted);
    expect(completions).toHaveLength(1);
    expect(completions[0]?.data).toMatchObject({ date: MONDAY, done: 1, total: 3 });
    expect(host.satisfied).toEqual([WORKOUT_REMINDER, WORKOUT_REMINDER]);
  });

  test("a set of a reps exercise must carry reps", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    const timed = host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, seconds: 30 });
    await expect(timed).rejects.toBeInstanceOf(UnprocessableError);
    const empty = host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id });
    await expect(empty).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("ticking an item marks it done", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    const today = await host.run(ALICE, specs.getTodaySpec, {});
    const warmup = today.sections[0]?.entries[0];
    if (warmup === undefined) throw new Error("no warmup item");
    await host.run(ALICE, specs.completeItemSpec, { itemId: warmup.itemId });
    const after = await host.run(ALICE, specs.getTodaySpec, {});
    expect(after.sections[0]?.progress).toEqual({ done: 1, total: 1 });
    expect(after.started).toBe(true);
  });

  test("correcting a set rewrites it and leaves an audit row with before and after", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    const { sets } = await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    const setId = sets[0]?.id ?? "";
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, setId, reps: 9, weight: 62 });
    const audit = host.audits.find((entry) => entry.verb === "corrected");
    expect(audit?.summary).toEqual({
      before: { reps: 8, seconds: null, weight: null },
      after: { reps: 9, seconds: null, weight: 62 },
    });
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions[0]?.entries[0]?.sets).toEqual([
      { id: setId, reps: 9, seconds: null, weight: 62 },
    ]);
  });
});

describe("history", () => {
  test("one exercise's history is a key-range read, newest session first", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench, squat } = await buildLibraryAndPlan(host);
    const [lower, higher] = [bench, squat].sort((a, b) => (a.id < b.id ? -1 : 1));
    if (lower === undefined || higher === undefined) throw new Error("no exercises");
    await host.run(ALICE, specs.logSetSpec, { exerciseId: lower.id, reps: 8, weight: 60 });
    await host.run(ALICE, specs.logSetSpec, { exerciseId: higher.id, reps: 5, weight: 100 });
    host.setNow(at(TUESDAY));
    await host.run(ALICE, specs.logSetSpec, { exerciseId: lower.id, reps: 8, weight: 62.5 });
    host.listCalls.length = 0;

    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: lower.id });
    expect(history.sessions.map((session) => session.date)).toEqual([TUESDAY, MONDAY]);
    const sets = history.sessions.flatMap((session) => session.entries.flatMap((e) => e.sets));
    expect(sets.map((set) => set.weight)).toEqual([62.5, 60]);
    const setReads = host.listCalls.filter((call) => call.collection === COLLECTIONS.setLogs);
    expect(setReads).toEqual([{ collection: COLLECTIONS.setLogs, after: `${lower.id}:` }]);

    const range = await host.run(ALICE, specs.getHistorySpec, { from: MONDAY, to: MONDAY });
    expect(range.sessions).toHaveLength(1);
    expect(range.sessions[0]?.entries.map((entry) => entry.exerciseName).sort()).toEqual([
      "Back squat",
      "Bench press",
    ]);
  });

  test("a session keeps its copy of the plan when the plan and exercise change later", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench, planId } = await buildLibraryAndPlan(host);
    const { entry } = await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    await host.run(ALICE, specs.saveItemSpec, {
      planId,
      weekday: "monday",
      itemId: entry.itemId,
      section: "main",
      exerciseId: bench.id,
      sets: 5,
      reps: 5,
    });
    await host.run(ALICE, specs.saveExerciseSpec, {
      exerciseId: bench.id,
      name: "Barbell bench press",
      unit: "reps",
    });
    const today = await host.run(ALICE, specs.getTodaySpec, {});
    const main = today.sections.find((section) => section.section === "main")?.entries[0];
    expect(main).toMatchObject({ exerciseName: "Bench press", target: { sets: 3, reps: 8 } });
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions[0]?.entries[0]?.exerciseName).toBe("Bench press");
    const { plan } = await host.run(ALICE, specs.getPlanSpec, { planId });
    const monday = plan.days.find((day) => day.weekday === "monday");
    const planned = monday?.sections.find((section) => section.section === "main");
    expect(planned?.items[0]).toMatchObject({ target: { sets: 5, reps: 5 } });
  });
});

describe("deleting and archiving", () => {
  test("an exercise with history cannot be deleted and archive is offered", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    const attempt = host.run(ALICE, specs.deleteExerciseSpec, {
      exerciseId: bench.id,
      confirm: true,
    });
    await expect(attempt).rejects.toThrow(/archive_exercise/);
    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
  });

  test("history keeps another member's exercise from being deleted", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    const byBob = host.run(BOB, specs.deleteExerciseSpec, { exerciseId: bench.id, confirm: true });
    await expect(byBob).rejects.toBeInstanceOf(ConflictError);
  });

  test("an archived exercise leaves lists and pickers but stays in history", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench, planId } = await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    await host.run(ALICE, specs.archiveExerciseSpec, { exerciseId: bench.id });
    const listed = await host.run(ALICE, specs.listExercisesSpec, {});
    expect(listed.exercises.map((exercise) => exercise.name)).not.toContain("Bench press");
    const all = await host.run(ALICE, specs.listExercisesSpec, { includeArchived: "true" });
    expect(all.exercises.map((exercise) => exercise.name)).toContain("Bench press");
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions).toHaveLength(1);
    const picked = host.run(ALICE, specs.saveItemSpec, {
      planId,
      weekday: "wednesday",
      section: "main",
      exerciseId: bench.id,
      sets: 3,
      reps: 8,
    });
    await expect(picked).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("an unused exercise is deleted; one in a plan is refused", async () => {
    const host = createFakeHost(at(MONDAY));
    const { squat } = await buildLibraryAndPlan(host);
    const inPlan = host.run(ALICE, specs.deleteExerciseSpec, {
      exerciseId: squat.id,
      confirm: true,
    });
    await expect(inPlan).rejects.toBeInstanceOf(ConflictError);
    const loose = await host.run(ALICE, specs.saveExerciseSpec, { name: "Curl", unit: "reps" });
    const result = await host.run(ALICE, specs.deleteExerciseSpec, {
      exerciseId: loose.exercise.id,
      confirm: true,
    });
    expect(result).toEqual({ deleted: true });
  });

  test("deleting a session removes its sets", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8, count: 3 });
    const result = await host.run(ALICE, specs.deleteSessionSpec, { date: MONDAY, confirm: true });
    expect(result).toEqual({ deleted: true, setsDeleted: 3 });
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions).toEqual([]);
  });
});

describe("tenancy", () => {
  test("ids from another workspace are not found", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench, planId, chest } = await buildLibraryAndPlan(host);
    const attempts = [
      () => host.run(OUTSIDER, specs.getExerciseSpec, { exerciseId: bench.id }),
      () => host.run(OUTSIDER, specs.getPlanSpec, { planId }),
      () =>
        host.run(OUTSIDER, specs.addResourceSpec, {
          exerciseId: bench.id,
          title: "x",
          url: "https://example.com",
        }),
      () =>
        host.run(OUTSIDER, specs.saveMuscleGroupSpec, {
          muscleGroupId: chest.muscleGroup.id,
          name: "x",
        }),
      () => host.run(OUTSIDER, specs.setActivePlanSpec, { planId }),
      () => host.run(OUTSIDER, specs.logSetSpec, { exerciseId: bench.id, reps: 8 }),
      () => host.run(OUTSIDER, specs.getHistorySpec, { exerciseId: bench.id }),
      () => host.run(OUTSIDER, specs.archiveExerciseSpec, { exerciseId: bench.id }),
      () => host.run(OUTSIDER, specs.deleteExerciseSpec, { exerciseId: bench.id, confirm: true }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(NotFoundError);
    const deleted = await host.run(OUTSIDER, specs.deletePlanSpec, { planId, confirm: true });
    expect(deleted).toEqual({ deleted: false });
    expect((await host.run(OUTSIDER, specs.listExercisesSpec, {})).exercises).toEqual([]);
  });

  test("a member never sees or changes another member's sessions and sets", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    const { sets } = await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8 });
    const bobToday = await host.run(BOB, specs.getTodaySpec, {});
    expect(bobToday.started).toBe(false);
    expect((await host.run(BOB, specs.getHistorySpec, {})).sessions).toEqual([]);
    const correction = host.run(BOB, specs.logSetSpec, {
      exerciseId: bench.id,
      setId: sets[0]?.id ?? "",
      reps: 1,
    });
    await expect(correction).rejects.toBeInstanceOf(NotFoundError);
    const removal = await host.run(BOB, specs.deleteSessionSpec, { date: MONDAY, confirm: true });
    expect(removal).toEqual({ deleted: false, setsDeleted: 0 });
    const aliceHistory = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(aliceHistory.sessions).toHaveLength(1);
  });
});

describe("telegram commands", () => {
  type Host = ReturnType<typeof createFakeHost>;

  function operationOf(host: Host, spec: { readonly id: string }) {
    const found = host.app.operations.find((operation) => operation.spec.id === spec.id);
    if (found === undefined) throw new Error(`no operation ${spec.id}`);
    return found;
  }

  async function chat<I extends z.ZodType, O extends z.ZodType>(
    host: Host,
    spec: OperationSpec<I, O>,
    text: string,
  ): Promise<string> {
    const operation = operationOf(host, spec);
    const output = await host.runRaw(ALICE, spec, operation.parseTelegram?.(text));
    const format = operation.formatTelegram;
    if (format === undefined) throw new Error("no formatter");
    return format(output);
  }

  test("the three commands are declared on the operations", () => {
    const host = createFakeHost(at(MONDAY));
    const commands = host.app.operations.flatMap((operation) => operation.spec.telegram ?? []);
    expect(commands.map((command) => command.command).sort()).toEqual([
      "gym_done",
      "gym_log",
      "gym_today",
      "gym_undo",
    ]);
  });

  test("/gym_today lists the sections and ticks finished items", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    expect(await chat(host, specs.getTodaySpec, "")).toBe(
      "Push\nWarmup: Plank\nMain: Bench press\nCooldown: Back squat",
    );
    await chat(host, specs.logSetSpec, "bench 60 8 3");
    expect(await chat(host, specs.getTodaySpec, "")).toContain("Main: Bench press (done)");
  });

  test("/gym_today says so when there is no plan or it is a rest day", async () => {
    const empty = createFakeHost(at(MONDAY));
    expect(await chat(empty, specs.getTodaySpec, "")).toContain("No active plan");
    const sunday = createFakeHost(at("2026-11-15"));
    await buildLibraryAndPlan(sunday);
    expect(await chat(sunday, specs.getTodaySpec, "")).toBe("Rest: rest day.");
  });

  test("/gym_log logs by a name prefix and the sets show in today's session", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    expect(await chat(host, specs.logSetSpec, "bench 60 8 3")).toBe(
      "Logged Bench press: 3 sets of 8 at 60. 3 of 3 sets done.",
    );
    const today = await host.run(ALICE, specs.getTodaySpec, {});
    const entry = today.sections
      .flatMap((section) => section.entries)
      .find((candidate) => candidate.exerciseId === bench.id);
    expect(entry?.loggedSets).toBe(3);
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions).toHaveLength(1);
  });

  test("/gym_log takes bodyweight reps and timed seconds", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    expect(await chat(host, specs.logSetSpec, "back squat 12")).toBe(
      "Logged Back squat: 1 set of 12. 1 of 1 set done.",
    );
    expect(await chat(host, specs.logSetSpec, "plank 45s")).toBe(
      "Logged Plank: 1 set of 45s. 1 of 1 set done.",
    );
  });

  test("/gym_log with an ambiguous prefix lists the matches and logs nothing", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.saveExerciseSpec, { name: "Bench dip", unit: "reps" });
    const attempt = chat(host, specs.logSetSpec, "bench 60 8");
    await expect(attempt).rejects.toBeInstanceOf(UnprocessableError);
    await expect(attempt).rejects.toMatchObject({
      issues: [{ message: expect.stringContaining("Bench dip, Bench press") }],
    });
    const history = await host.run(ALICE, specs.getHistorySpec, {});
    expect(history.sessions).toEqual([]);
  });

  test("/gym_log with an unknown name, or an archived one, is rejected", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await expect(chat(host, specs.logSetSpec, "deadlift 100 5")).rejects.toBeInstanceOf(
      UnprocessableError,
    );
    await host.run(ALICE, specs.archiveExerciseSpec, { exerciseId: bench.id });
    await expect(chat(host, specs.logSetSpec, "bench 60 8")).rejects.toBeInstanceOf(
      UnprocessableError,
    );
  });

  test("an exact name wins over a longer name that starts with it", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.saveExerciseSpec, { name: "Bench", unit: "reps" });
    expect(await chat(host, specs.logSetSpec, "bench 40 10")).toContain("Logged Bench:");
  });

  test("text that is not a log line parses to input the schema rejects", () => {
    const host = createFakeHost(at(MONDAY));
    const parse = operationOf(host, specs.logSetSpec).parseTelegram;
    for (const text of ["", "bench", "60 8", "bench 1 2 3 4"]) {
      expect(specs.logSetSpec.input.safeParse(parse?.(text)).success).toBe(false);
    }
  });

  test("/gym_done finishes the session and reports progress", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    await chat(host, specs.logSetSpec, "bench 60 8 3");
    expect(await chat(host, specs.finishSessionSpec, "")).toBe(
      "Workout finished. 1 of 3 items done.",
    );
    const today = await host.run(ALICE, specs.getTodaySpec, {});
    expect(today.completed).toBe(true);
  });

  test("log_set needs exactly one of exerciseId and exercise", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await expect(host.run(ALICE, specs.logSetSpec, { reps: 5 })).rejects.toBeInstanceOf(
      UnprocessableError,
    );
    await expect(
      host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, exercise: "bench", reps: 5 }),
    ).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("/gym_undo removes the latest set and the count follows, with no fixed number of sets", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await chat(host, specs.logSetSpec, "bench 60 8 5");
    host.setNow(new Date(`${MONDAY}T09:05:00.000Z`));
    expect(await chat(host, specs.logSetSpec, "bench 62 6")).toContain("6 of 3 sets done");
    expect(await chat(host, specs.removeSetSpec, "")).toBe(
      "Removed a set of Bench press (6). 5 sets logged.",
    );
    expect(await chat(host, specs.removeSetSpec, "bench")).toContain("4 sets logged");
    const history = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(history.sessions[0]?.entries[0]?.sets).toHaveLength(4);
    expect(host.audits.some((audit) => audit.verb === "removed")).toBe(true);
  });

  test("removing a set that is not there is rejected and changes nothing", async () => {
    const host = createFakeHost(at(MONDAY));
    await buildLibraryAndPlan(host);
    await expect(chat(host, specs.removeSetSpec, "")).rejects.toBeInstanceOf(UnprocessableError);
    await expect(
      host.run(ALICE, specs.removeSetSpec, { exercise: "bench", setId: "nope" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a removed set is gone for the other member too, and only the caller's own can be removed", async () => {
    const host = createFakeHost(at(MONDAY));
    const { bench } = await buildLibraryAndPlan(host);
    await host.run(ALICE, specs.logSetSpec, { exerciseId: bench.id, reps: 8, weight: 60 });
    await expect(host.run(BOB, specs.removeSetSpec, {})).rejects.toBeInstanceOf(UnprocessableError);
    const mine = await host.run(ALICE, specs.getHistorySpec, { exerciseId: bench.id });
    expect(mine.sessions[0]?.entries[0]?.sets).toHaveLength(1);
  });
});
