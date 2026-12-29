import { describe, expect, test } from "bun:test";
import type { NotifyChannel } from "@khizana/shared/host";
import { fireEvent, screen } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { UnsubscribeCard } from "./unsubscribe-card";

const NO_CONTENT = 204;
const EMAIL = "email" satisfies NotifyChannel;
const TELEGRAM = "telegram" satisfies NotifyChannel;

/** Previews the link as `channel` and answers the unsubscribe itself with `status`. */
function answer(status: number, channel: NotifyChannel | null = EMAIL) {
  return stubFetch((call) => {
    if (call.method === "GET") {
      if (channel === null) return json({ code: "internal", message: "Down" }, 500);
      return json({ app: "fixture", channel });
    }
    if (status === NO_CONTENT) return new Response(null, { status });
    return json({ code: "not_found", message: "Not found" }, status);
  });
}

function posts(calls: ReturnType<typeof answer>) {
  return calls.filter((call) => call.method === "POST");
}

async function confirm() {
  fireEvent.click(await screen.findByRole("button", { name: "Unsubscribe" }));
}

describe("unsubscribe confirm page", () => {
  test("opening it changes nothing until the button is pressed", async () => {
    const calls = answer(NO_CONTENT);
    renderWithProviders(<UnsubscribeCard token="t1" />);
    expect(await screen.findByRole("heading", { name: "Stop these emails?" })).toBeDefined();
    expect(
      screen.getByText(
        "You will no longer get emails from this app in this workspace. Its notifications still show in Khizana.",
      ),
    ).toBeDefined();
    expect(posts(calls)).toHaveLength(0);
    expect(new URL(calls[0]?.url ?? "").searchParams.get("token")).toBe("t1");

    await confirm();
    expect(await screen.findByRole("heading", { name: "You are unsubscribed" })).toBeDefined();
    expect(
      screen.getByText(
        "We will not email you from this app in this workspace again. Its notifications still show in Khizana.",
      ),
    ).toBeDefined();
    const [call] = posts(calls);
    const url = new URL(call?.url ?? "");
    expect(call?.method).toBe("POST");
    expect(url.pathname).toBe("/api/notifications/unsubscribe");
    expect(url.searchParams.get("token")).toBe("t1");
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("a Telegram link talks about Telegram messages", async () => {
    answer(NO_CONTENT, TELEGRAM);
    renderWithProviders(<UnsubscribeCard token="t1" />);
    expect(
      await screen.findByRole("heading", { name: "Stop these Telegram messages?" }),
    ).toBeDefined();
    await confirm();
    expect(
      await screen.findByText(
        "We will not send you Telegram messages from this app in this workspace again. Its notifications still show in Khizana.",
      ),
    ).toBeDefined();
  });

  test("a preview that cannot be read still lets the member unsubscribe", async () => {
    const calls = answer(NO_CONTENT, null);
    renderWithProviders(<UnsubscribeCard token="t1" />);
    expect(await screen.findByRole("heading", { name: "Stop these messages?" })).toBeDefined();
    await confirm();
    expect(await screen.findByRole("heading", { name: "You are unsubscribed" })).toBeDefined();
    expect(posts(calls)).toHaveLength(1);
  });

  test("an expired or tampered link says so and offers nothing to press", async () => {
    answer(404);
    renderWithProviders(<UnsubscribeCard token="expired" />);
    await confirm();
    expect(await screen.findByRole("heading", { name: "This link does not work" })).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("a link with no token is invalid from the start", () => {
    const calls = answer(NO_CONTENT);
    renderWithProviders(<UnsubscribeCard token={null} />);
    expect(screen.getByRole("heading", { name: "This link does not work" })).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("too many attempts asks to wait and allows another try", async () => {
    answer(429);
    renderWithProviders(<UnsubscribeCard token="t1" />);
    await confirm();
    expect(await screen.findByRole("heading", { name: "Too many attempts" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });

  test("a failure keeps the way to try again, with focus on the new message", async () => {
    answer(500);
    renderWithProviders(<UnsubscribeCard token="t1" />);
    await confirm();
    const heading = await screen.findByRole("heading", { name: "We could not unsubscribe you" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });
});
