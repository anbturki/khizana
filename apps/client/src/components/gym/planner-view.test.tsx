import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { ACTIVE_PLAN, BENCH, BENCH_ID, CHEST_ID, PLAN_ID, stubGym } from "@/test/gym-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { PlannerView } from "./planner-view";

const BASE = "/team/a/gym";
const MONDAY = { weekday: "monday", label: "Push", rest: false, sections: [] };
const PLAN = { id: PLAN_ID, name: "Push Pull Legs", active: true, days: [MONDAY] };

function stubPlanner() {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (call.method !== "GET") return json({ plan: PLAN });
    if (path.endsWith(`/plans/${PLAN_ID}`)) return json({ plan: PLAN });
    if (path.endsWith("/plans")) return json({ plans: [ACTIVE_PLAN] });
    if (path.endsWith("/exercises")) return json({ exercises: [BENCH] });
    if (path.endsWith("/muscle_groups"))
      return json({ muscleGroups: [{ id: CHEST_ID, name: "Chest" }] });
    return json({});
  });
}

describe("gym planner", () => {
  test("with no plan yet it asks for a name, centred", async () => {
    stubGym();
    renderWithProviders(<PlannerView base={BASE} />);
    expect(await screen.findByText("Create your first plan")).toBeDefined();
    expect(screen.getByLabelText("Plan name")).toBeDefined();
  });

  test("adds a library exercise to the chosen section with a starting target", async () => {
    visit(`${BASE}?view=planner&day=monday&section=warmup`);
    const calls = stubPlanner();
    renderWithProviders(<PlannerView base={BASE} />);
    expect(await screen.findByRole("region", { name: "Warmup" })).toBeDefined();
    expect(
      screen.getByText("Adding to Warmup. Choose another section with its Add button."),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add Bench press" }));
    await waitFor(() => {
      const item = calls.find((call) => call.url.endsWith("/items"));
      expect(item?.body).toEqual({
        planId: PLAN_ID,
        weekday: "monday",
        section: "warmup",
        exerciseId: BENCH_ID,
        sets: 3,
        reps: 10,
      });
    });
  });

  test("a weekday not in the plan cannot take exercises until it is added", async () => {
    visit(`${BASE}?view=planner&day=tuesday`);
    stubPlanner();
    renderWithProviders(<PlannerView base={BASE} />);
    expect(await screen.findByText(/This day is not in the plan yet/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Add Bench press" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Add this day" })).toBeDefined();
  });
});
