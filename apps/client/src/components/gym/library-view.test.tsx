import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { BENCH, PLANK, stubGym } from "@/test/gym-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { LibraryView } from "./library-view";

describe("gym library", () => {
  test("an empty library is centred with a way to add the first exercise", async () => {
    stubGym();
    renderWithProviders(<LibraryView />);
    expect(await screen.findByText("No exercises yet")).toBeDefined();
    expect(screen.getAllByRole("button", { name: "New exercise" })).toHaveLength(2);
  });

  test("search text and the muscle group chip filter the list and live in the URL", async () => {
    visit("/team/a/gym?view=library");
    stubGym({ exercises: [BENCH, PLANK] });
    renderWithProviders(<LibraryView />);
    expect(await screen.findByText("Plank")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "bench" } });
    expect(window.location.search).toBe("?view=library&q=bench");
    expect(screen.queryByText("Plank")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Chest" }));
    expect(screen.getByText("Bench press")).toBeDefined();
    expect(screen.queryByText("Plank")).toBeNull();
  });

  test("the switch shows muscle groups with a field to create one", async () => {
    visit("/team/a/gym?view=library&kind=muscle-groups");
    stubGym();
    renderWithProviders(<LibraryView />);
    expect(await screen.findByText("Chest")).toBeDefined();
    expect(screen.getByRole("button", { name: "Muscle groups" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByLabelText("New muscle group")).toBeDefined();
  });
});
