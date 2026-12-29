import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { localDate } from "@/features/gym/local-date";
import {
  ACTIVE_PLAN,
  BENCH,
  BENCH_ID,
  BENCH_ITEM,
  PLANK,
  stubGym,
  todayWith,
} from "@/test/gym-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { TodayView } from "./today-view";

const BASE = "/team/a/gym";

describe("gym today", () => {
  test("a fresh install shows the first-run choices, centred, and asks with the local date", async () => {
    const calls = stubGym();
    renderWithProviders(<TodayView base={BASE} />);
    expect(await screen.findByText("Nothing planned yet")).toBeDefined();
    const plan = screen.getByRole("link", { name: "Create a plan" });
    expect(plan.getAttribute("href")).toBe(`${BASE}?view=planner`);
    fireEvent.click(screen.getByRole("button", { name: "Add an exercise" }));
    expect(window.location.search).toBe("?exercise-form=");
    const today = calls.find((call) => call.url.includes("/today"));
    expect(new URL(today?.url ?? "http://x").searchParams.get("date")).toBe(localDate(new Date()));
  });

  test("today's workout is grouped by section with progress", async () => {
    stubGym({ today: todayWith, plans: [ACTIVE_PLAN], exercises: [BENCH, PLANK] });
    renderWithProviders(<TodayView base={BASE} />);
    expect(await screen.findByRole("heading", { name: "Push" })).toBeDefined();
    expect(screen.getByText("0 of 2 done")).toBeDefined();
    expect(screen.getByRole("region", { name: "Main" })).toBeDefined();
    expect(screen.getByRole("region", { name: "Cooldown" })).toBeDefined();
    expect(screen.queryByRole("region", { name: "Warmup" })).toBeNull();
    expect(screen.getByText(/3 x 8 at 60 kg/)).toBeDefined();
    expect(screen.getByText(/2 x 30 s/)).toBeDefined();
  });

  test("ticking an item sends the local date", async () => {
    const calls = stubGym({ today: todayWith, plans: [ACTIVE_PLAN], exercises: [BENCH, PLANK] });
    renderWithProviders(<TodayView base={BASE} />);
    fireEvent.click(await screen.findByRole("button", { name: "Mark done: Bench press" }));
    await waitFor(() => {
      const tick = calls.find((call) => call.url.endsWith("/completed_items"));
      expect(tick?.body).toEqual({
        date: localDate(new Date()),
        itemId: BENCH_ITEM,
        completed: true,
      });
    });
  });

  test("a set is logged with reps and weight; an invalid one is refused before sending", async () => {
    visit(`${BASE}?item=${BENCH_ITEM}`);
    const calls = stubGym({ today: todayWith, plans: [ACTIVE_PLAN], exercises: [BENCH, PLANK] });
    renderWithProviders(<TodayView base={BASE} />);
    const reps = (await screen.findByLabelText("Reps")) as HTMLInputElement;
    expect(reps.value).toBe("8");
    fireEvent.change(reps, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Log set" }));
    expect(await screen.findByText(/Enter a whole number above zero/)).toBeDefined();
    expect(calls.some((call) => call.url.endsWith("/sets"))).toBe(false);
    fireEvent.change(reps, { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Log set" }));
    await waitFor(() => {
      const logged = calls.find((call) => call.url.endsWith("/sets"));
      expect(logged?.body).toEqual({
        date: localDate(new Date()),
        exerciseId: BENCH_ID,
        itemId: BENCH_ITEM,
        reps: 10,
        weight: 60,
      });
    });
  });

  test("finishing the workout sends the local date", async () => {
    const calls = stubGym({ today: todayWith, plans: [ACTIVE_PLAN], exercises: [BENCH, PLANK] });
    renderWithProviders(<TodayView base={BASE} />);
    fireEvent.click(await screen.findByRole("button", { name: "Finish workout" }));
    await waitFor(() => {
      const finish = calls.find((call) => call.url.endsWith("/finished_sessions"));
      expect(finish?.body).toEqual({ date: localDate(new Date()) });
    });
  });
});
