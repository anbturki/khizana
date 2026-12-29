import { describe, expect, test } from "bun:test";
import { act, screen, waitFor } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { BENCH_ID, stubGym } from "@/test/gym-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { GymOverlays } from "./gym-overlays";

const DETAIL = {
  id: BENCH_ID,
  name: "Bench press",
  unit: "reps",
  muscleGroupIds: [],
  machineIds: [],
  equipment: "Barbell",
  howTo: "Lower to the chest.",
  resources: [{ id: "eeeeeeeeeeeeeeee", title: "Form guide", url: "https://example.com/v" }],
  archived: false,
  logged: true,
  muscleGroups: [],
  machines: [],
  hasHistory: true,
};

const HISTORY = {
  sessions: [
    {
      date: "2026-11-02",
      dayLabel: "Push",
      completed: true,
      entries: [
        {
          exerciseId: BENCH_ID,
          exerciseName: "Bench press",
          section: "main",
          sets: [1, 2, 3].map((n) => ({ id: `s${n}`, reps: 10, seconds: null, weight: 22 })),
        },
      ],
    },
  ],
};

function stubDetail() {
  stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith("/history")) return json(HISTORY);
    if (path.endsWith(`/exercises/${BENCH_ID}`)) return json({ exercise: DETAIL });
    return json({ exercises: [], muscleGroups: [], machines: [] });
  });
}

describe("gym overlays", () => {
  test("a shared ?exercise link opens the detail with its links and last sessions", async () => {
    stubDetail();
    visit(`/team/a/gym?view=library&exercise=${BENCH_ID}`);
    renderWithProviders(<GymOverlays />);
    expect(await screen.findByRole("dialog", { name: "Bench press" })).toBeDefined();
    const link = screen.getByRole("link", { name: /Form guide/ });
    expect(link.getAttribute("href")).toBe("https://example.com/v");
    expect(await screen.findByText("3 x 10 at 22 kg")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  test("an id that is not a record id opens nothing", () => {
    stubGym();
    visit("/team/a/gym?exercise=../../admin&exercise-form=nope");
    renderWithProviders(<GymOverlays />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("the new exercise form opens from the URL and Back closes only it", async () => {
    stubGym();
    visit("/team/a/gym?view=library");
    renderWithProviders(<GymOverlays />);
    act(() =>
      window.history.pushState(
        { khizanaOverlay: "exercise-form" },
        "",
        "?view=library&exercise-form=",
      ),
    );
    expect(await screen.findByRole("dialog", { name: "New exercise" })).toBeDefined();
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.search).toBe("?view=library");
  });
});
