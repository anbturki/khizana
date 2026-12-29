import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { AgentsPanel } from "./agents-panel";

const CONNECTIONS = "/api/workspaces/w1/mcp-connections";
const INSTALLATIONS = "/api/workspaces/w1/installations";
const EMPTY_LIST = { object: "list", data: [], hasMore: false, nextCursor: null };
const CONNECTION = {
  id: "c1",
  name: "Laptop",
  scopes: ["read"],
  miniApps: null,
  createdAt: "2026-09-27T10:00:00.000Z",
};

function routes(connections: (call: StubbedCall) => Response) {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path === INSTALLATIONS) return json(EMPTY_LIST);
    if (path.startsWith(CONNECTIONS)) return connections(call);
    return json({ message: "unexpected" }, 500);
  });
}

describe("connected agents", () => {
  test("no connections: the MCP URL and a centred empty state", async () => {
    routes(() => json({ items: [] }));
    renderWithProviders(<AgentsPanel />);
    expect(await screen.findByText("No agents connected")).toBeDefined();
    expect((screen.getByLabelText("Server URL") as HTMLInputElement).value).toBe(
      "http://localhost:3960/mcp",
    );
  });

  test("a failed load offers a retry that loads again", async () => {
    let attempts = 0;
    routes(() => {
      attempts += 1;
      if (attempts === 1) return json({ message: "Down for a moment." }, 503);
      return json({ items: [CONNECTION] });
    });
    renderWithProviders(<AgentsPanel />);
    expect(await screen.findByText("Down for a moment.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Laptop")).toBeDefined();
  });

  test("a new key is shown once with the Claude Code command, and the request carries the form", async () => {
    const calls = routes((call) => {
      if (call.method === "POST") {
        return json({ connection: CONNECTION, key: "pk_live_secret" }, 201);
      }
      return json({ items: [] });
    });
    renderWithProviders(<AgentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect an agent" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Laptop" } });
    fireEvent.click(screen.getByRole("button", { name: "Create key" }));

    const key = await screen.findByLabelText("Key");
    expect((key as HTMLInputElement).value).toBe("pk_live_secret");
    const command = screen.getByLabelText("Add to Claude Code") as HTMLInputElement;
    expect(command.value).toBe(
      'claude mcp add --transport http khizana http://localhost:3960/mcp --header "Authorization: Bearer pk_live_secret"',
    );
    const post = calls.find((call) => call.method === "POST");
    expect(post?.body).toEqual({ name: "Laptop", scopes: ["read"] });
    const stored = Object.values(window.localStorage).join("");
    expect(stored).not.toContain("pk_live_secret");
  });

  test("revoking asks first, then calls the api", async () => {
    const calls = routes((call) => {
      if (call.method === "DELETE") return new Response(null, { status: 204 });
      return json({ items: [CONNECTION] });
    });
    renderWithProviders(<AgentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Revoke Laptop" }));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
    await waitFor(() =>
      expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/c1"))).toBe(true),
    );
  });
});
