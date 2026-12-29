import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { usePage } from "./hooks";
import { useAutosave } from "./use-autosave";

const PAGE = "33333333-3333-4333-8333-333333333333";
const AT = "2026-11-09T10:00:00.000Z";

function detail(docVersion: number) {
  return {
    id: PAGE,
    spaceId: "s",
    parentId: null,
    position: 0,
    title: "Plan",
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    archivedAt: null,
    updatedAt: AT,
    doc: { type: "doc", content: [] },
    docVersion,
    createdAt: AT,
    ancestors: [],
  };
}

function Probe() {
  const page = usePage("w1", PAGE);
  const autosave = useAutosave({ workspaceId: "w1", pageId: PAGE, docVersion: 3, delayMs: 0 });
  return (
    <>
      <span data-testid="cached">{page.data?.docVersion ?? "none"}</span>
      <button onClick={() => autosave.schedule({ type: "doc", content: [] })} type="button">
        save
      </button>
    </>
  );
}

describe("autosave and the page cache", () => {
  test("a stored save leaves the cached page at the saved version, so a return saves from it", async () => {
    const calls = stubFetch((call) => json(detail(call.method === "PATCH" ? 4 : 3)));
    renderWithProviders(<Probe />);
    await waitFor(() => expect(screen.getByTestId("cached").textContent).toBe("3"));
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "save" }));
    });
    await waitFor(() => expect(screen.getByTestId("cached").textContent).toBe("4"));
    expect(calls.filter((call) => call.method === "GET")).toHaveLength(1);
  });
});
