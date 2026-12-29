import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { ActivityFeed } from "./activity-feed";

const ACTIVITY_PATH = "/activity";

function entry(id: string, result: "success" | "failure" = "success") {
  return {
    id,
    at: new Date().toISOString(),
    actor: { kind: "mcp_client", id: "c1", label: "Laptop" },
    action: `miniapp.installed.${id}`,
    app: "platform",
    target: { kind: "mini_app_installation", id: "fixture" },
    result,
    source: "mcp",
    agent: null,
  };
}

function page(data: unknown[], nextCursor: string | null) {
  return { object: "list", data, hasMore: nextCursor !== null, nextCursor };
}

function isActivity(call: StubbedCall): boolean {
  return new URL(call.url).pathname.endsWith(ACTIVITY_PATH);
}

describe("activity", () => {
  test("an empty workspace says so", async () => {
    stubFetch(() => json(page([], null)));
    renderWithProviders(<ActivityFeed />);
    expect(await screen.findByText("No activity yet")).toBeDefined();
  });

  test("entries show who did what, failures are marked, and more pages load by cursor", async () => {
    const calls = stubFetch((call) => {
      if (!isActivity(call)) return json(page([], null));
      const cursor = new URL(call.url).searchParams.get("cursor");
      if (cursor === null) return json(page([entry("a", "failure")], "next-1"));
      return json(page([entry("b")], null));
    });
    renderWithProviders(<ActivityFeed />);
    expect(await screen.findByText("miniapp.installed.a")).toBeDefined();
    expect(screen.getByText("1 today, 1 failed")).toBeDefined();
    expect(screen.getAllByText("Laptop")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("miniapp.installed.b")).toBeDefined();
    const activityCalls = calls.filter(isActivity);
    expect(new URL(activityCalls[1]?.url ?? "").searchParams.get("cursor")).toBe("next-1");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  test("an agent shows by its kind, and what it reported stays plain, unverified text", async () => {
    const reported = "<img src=x onerror=alert(1)>";
    const agentEntry = {
      ...entry("c"),
      action: "page.updated",
      agent: { kind: "claude-code", name: reported, version: "2.1.0" },
    };
    stubFetch((call) => json(page(isActivity(call) ? [agentEntry] : [], null)));
    const { container } = renderWithProviders(<ActivityFeed />);
    expect(await screen.findByText("Claude Code")).toBeDefined();
    expect(screen.getByText("edited")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Claude Code/ }));
    expect(screen.getByText(`${reported} 2.1.0`, { exact: false })).toBeDefined();
    expect(screen.getByText("(not verified)")).toBeDefined();
    expect(container.querySelector("img")).toBeNull();
  });

  test("a load failure is shown with a retry", async () => {
    stubFetch(() => json({ message: "Activity is unavailable." }, 500));
    renderWithProviders(<ActivityFeed />);
    expect(await screen.findByText("Activity is unavailable.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });
});
