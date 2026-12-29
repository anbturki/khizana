import { describe, expect, mock, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/render";
import { LoggedSets } from "./logged-sets";

const SETS = [
  { id: "s1", reps: 8, seconds: null, weight: 60 },
  { id: "s2", reps: 8, seconds: null, weight: 60 },
  { id: "s3", reps: 6, seconds: null, weight: 60 },
  { id: "s4", reps: 5, seconds: null, weight: 60 },
];

describe("logged sets", () => {
  test("sets past the target are listed and any logged set can be removed", () => {
    const onRemove = mock((_setId: string) => undefined);
    renderWithProviders(<LoggedSets next={5} onRemove={onRemove} sets={SETS} total={5} />);
    expect(screen.getAllByRole("button", { name: /Remove set/ })).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Remove set 3" }));
    expect(onRemove).toHaveBeenCalledWith("s3");
  });

  test("without a remove handler there are no remove buttons", () => {
    renderWithProviders(<LoggedSets next={5} sets={SETS} total={5} />);
    expect(screen.queryByRole("button", { name: /Remove set/ })).toBeNull();
  });
});
