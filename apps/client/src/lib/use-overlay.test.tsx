import { describe, expect, test } from "bun:test";
import { act, render, screen, waitFor } from "@testing-library/react";
import { visit } from "@/test/navigation-mock";
import { OVERLAY_PARAMS, readTextParam } from "./overlay-url";
import { type Overlay, useOverlay } from "./use-overlay";

let current: Overlay | null = null;

function Probe() {
  const overlay = useOverlay(OVERLAY_PARAMS.search);
  current = overlay;
  return <p>{readTextParam(overlay.params, OVERLAY_PARAMS.search) ?? "closed"}</p>;
}

function overlay(): Overlay {
  if (current === null) throw new Error("Probe has not rendered.");
  return current;
}

describe("overlay in the URL", () => {
  test("opening pushes, typing replaces, Back closes in one step", async () => {
    visit("/team?lang=ar");
    render(<Probe />);
    const before = window.history.length;
    act(() => overlay().open());
    act(() => overlay().replace("wo"));
    act(() => overlay().replace("wor"));
    expect(window.history.length).toBe(before + 1);
    expect(window.location.search).toBe("?lang=ar&search=wor");
    expect(screen.getByText("wor")).toBeDefined();
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByText("closed")).toBeDefined());
    expect(window.location.search).toBe("?lang=ar");
  });

  test("a shared link opens the overlay, and closing it keeps the page in history", () => {
    visit("/team?search=notes&x=1");
    render(<Probe />);
    expect(screen.getByText("notes")).toBeDefined();
    const before = window.history.length;
    act(() => overlay().close());
    expect(window.location.pathname).toBe("/team");
    expect(window.location.search).toBe("?x=1");
    expect(window.history.length).toBe(before);
  });

  test("swapping to another overlay changes both parameters in one entry", () => {
    visit("/team?search=work");
    render(<Probe />);
    const before = window.history.length;
    act(() => overlay().swapTo(OVERLAY_PARAMS.addApps, "wiki"));
    expect(window.location.search).toBe("?add-apps=wiki");
    expect(window.history.length).toBe(before);
  });
});
