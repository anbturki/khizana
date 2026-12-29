import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";

const PATCH_SUFFIX = "/reminders/practice/daily";
const DAILY = {
  app: "practice",
  key: "daily",
  label: "Daily session",
  enabled: false,
  timeOfDay: "09:00",
  nextFireAt: null,
};

function stubBackend(reminders: readonly object[]): StubbedCall[] {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith(PATCH_SUFFIX) && call.method === "PATCH")
      return json({ ...DAILY, ...(call.body as object) });
    if (path.endsWith("/reminders")) return json({ timeZone: "UTC", data: reminders });
    if (path.endsWith("/notification_settings")) return json({ data: [] });
    return json({ object: "list", data: [], hasMore: false, nextCursor: null });
  });
}

async function openNotifications(reminders: readonly object[]) {
  const calls = stubBackend(reminders);
  visit("/team?settings=notifications");
  renderWithProviders(<WorkspaceOverlays />);
  return {
    calls,
    view: within(await screen.findByRole("dialog", { name: /Settings|Notifications/ })),
  };
}

describe("reminders section", () => {
  test("lists each declared reminder with its time and the member's zone", async () => {
    const { view } = await openNotifications([DAILY]);
    expect(await view.findByText("Daily session")).toBeDefined();
    expect(view.getByText(/Times are in UTC/)).toBeDefined();
    const time = view.getByLabelText("Time for Daily session") as HTMLInputElement;
    expect(time.value).toBe("09:00");
  });

  test("the switch turns the reminder on", async () => {
    const { calls, view } = await openNotifications([DAILY]);
    fireEvent.click(await view.findByRole("switch", { name: "Remind me: Daily session" }));
    await waitFor(() => {
      const patches = calls.filter((c) => c.method === "PATCH");
      expect(patches).toHaveLength(1);
      expect(patches[0]?.body).toEqual({ enabled: true });
    });
  });

  test("a changed time is saved on blur", async () => {
    const { calls, view } = await openNotifications([DAILY]);
    const time = (await view.findByLabelText("Time for Daily session")) as HTMLInputElement;
    fireEvent.change(time, { target: { value: "07:45" } });
    fireEvent.blur(time);
    await waitFor(() => {
      expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ timeOfDay: "07:45" });
    });
  });

  test("with no declared reminders the section is absent", async () => {
    const { view } = await openNotifications([]);
    await view.findByRole("heading", { name: "Notifications" });
    expect(view.queryByText("Reminders")).toBeNull();
  });
});
