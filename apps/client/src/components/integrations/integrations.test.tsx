import { describe, expect, test } from "bun:test";
import { TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { TELEGRAM_LINK_POLL_MS } from "@/features/integrations/link-code";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders, TEST_USER } from "@/test/render";

const LINK_PATH = "/api/me/telegram_link";
const CODES_PATH = "/api/me/telegram_link/codes";
const NOT_LINKED = { status: TELEGRAM_LINK_STATUSES.notLinked };
const LINKED = {
  status: TELEGRAM_LINK_STATUSES.linked,
  username: "ali_t",
  linkedAt: "2026-11-08T10:00:00Z",
};
const MINUTE_MS = 60_000;

function issuedCode(expiresInMs: number) {
  return {
    code: "AbC123",
    deepLink: "https://t.me/khizana_bot?start=AbC123",
    expiresAt: new Date(Date.now() + expiresInMs).toISOString(),
  };
}

interface Backend {
  link: object;
  code: object;
}

function stubBackend(backend: Backend): StubbedCall[] {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path === CODES_PATH) return json(backend.code, 201);
    if (path === LINK_PATH && call.method === "DELETE") return new Response(null, { status: 204 });
    if (path === LINK_PATH) return json(backend.link);
    if (path.endsWith("/notification_settings") && call.method === "PUT") return json(call.body);
    if (path.endsWith("/notification_settings")) {
      return json({
        data: [
          { app: "fixture", category: "all", channel: "email", enabled: true },
          { app: "fixture", category: "all", channel: "telegram", enabled: false },
        ],
      });
    }
    if (path.endsWith("/push/config")) return json({ enabled: true, publicKey: "key" });
    return json({ object: "list", data: [], hasMore: false, nextCursor: null });
  });
}

function openAt(url: string, backend: Backend) {
  const calls = stubBackend(backend);
  visit(url);
  renderWithProviders(<WorkspaceOverlays />);
  return calls;
}

async function dialog() {
  return within(await screen.findByRole("dialog", { name: /Settings|Telegram|Integrations/ }));
}

function callsTo(calls: StubbedCall[], path: string, method: string) {
  return calls.filter((call) => new URL(call.url).pathname === path && call.method === method);
}

describe("integrations section", () => {
  test("lists Telegram as not linked, email as linked and web push where the server offers it", async () => {
    openAt("/team?settings=integrations", { link: NOT_LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    expect(view.getByRole("heading", { level: 2, name: "Integrations" })).toBeDefined();
    expect(await view.findByText("Not linked")).toBeDefined();
    expect(view.getByText("Reminders and commands in a chat. Not linked yet.")).toBeDefined();
    expect(view.getByText(`Reminders sent to ${TEST_USER.email}.`)).toBeDefined();
    expect(view.getByText("Linked")).toBeDefined();
    expect(await view.findByText("Web push")).toBeDefined();
    const [desktopNav] = view.getAllByRole("navigation", { name: "Settings sections" });
    expect(
      within(desktopNav as HTMLElement)
        .getByRole("button", { name: "Integrations" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  test("a linked chat shows its handle and opens the Telegram view", async () => {
    openAt("/team?x=1&settings=integrations", { link: LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    expect(await view.findByText("Linked as @ali_t.")).toBeDefined();
    const [manage] = view.getAllByRole("button", { name: "Manage" });
    fireEvent.click(manage as HTMLElement);
    expect(window.location.search).toBe("?x=1&settings=telegram");
  });
});

describe("link Telegram", () => {
  test(
    "a code shows the message and deep link, then the page updates once the bot links the chat",
    async () => {
      const backend: Backend = { link: NOT_LINKED, code: issuedCode(10 * MINUTE_MS) };
      const calls = openAt("/team?settings=telegram", backend);
      const view = await dialog();
      fireEvent.click(await view.findByRole("button", { name: "Get a code" }));
      expect(await view.findByText("/link AbC123")).toBeDefined();
      expect(view.getByText("Search for @khizana_bot, or use the button.")).toBeDefined();
      expect(view.getByText(/The code expires in (10:00|9:5\d)\./)).toBeDefined();
      const open = view.getByRole("link", { name: /Open Telegram/ });
      expect(open.getAttribute("href")).toBe("https://t.me/khizana_bot?start=AbC123");
      expect(open.getAttribute("target")).toBe("_blank");
      expect(callsTo(calls, CODES_PATH, "POST")).toHaveLength(1);
      expect(view.getByText("Connecting: waiting for your message to @khizana_bot")).toBeDefined();

      backend.link = LINKED;
      const heading = await view.findByRole(
        "heading",
        { level: 2, name: "Telegram" },
        { timeout: TELEGRAM_LINK_POLL_MS * 2 },
      );
      expect(view.getByText("Linked as @ali_t.")).toBeDefined();
      expect(view.getByText("Connected")).toBeDefined();
      expect(view.queryByText(/Connecting:/)).toBeNull();
      expect(document.activeElement).toBe(heading);
    },
    TELEGRAM_LINK_POLL_MS * 3,
  );

  test("an expired code offers a new one and no deep link", async () => {
    openAt("/team?settings=telegram", { link: NOT_LINKED, code: issuedCode(-MINUTE_MS) });
    const view = await dialog();
    fireEvent.click(await view.findByRole("button", { name: "Get a code" }));
    expect(await view.findByText("This code expired. Get a new one to keep going.")).toBeDefined();
    expect(view.queryByRole("link", { name: /Open Telegram/ })).toBeNull();
    expect(view.getByRole("button", { name: "New code" })).toBeDefined();
  });

  test("unlinking asks first, then removes the link", async () => {
    const calls = openAt("/team?settings=telegram", { link: LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    fireEvent.click(await view.findByRole("button", { name: "Unlink Telegram" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Unlink Telegram?" }));
    expect(callsTo(calls, LINK_PATH, "DELETE")).toHaveLength(0);
    fireEvent.click(confirm.getByRole("button", { name: "Unlink Telegram" }));
    await waitFor(() => expect(callsTo(calls, LINK_PATH, "DELETE")).toHaveLength(1));
  });

  test("per-app switches are the notification settings for Telegram", async () => {
    const calls = openAt("/team?settings=telegram", {
      link: NOT_LINKED,
      code: issuedCode(MINUTE_MS),
    });
    const view = await dialog();
    expect(view.getByText("Once linked, apps may use Telegram for")).toBeDefined();
    fireEvent.click(await view.findByRole("switch", { name: "fixture on Telegram" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.body).toEqual({
      app: "fixture",
      category: "all",
      channel: "telegram",
      enabled: true,
    });
  });

  test("the phone header steps back to Integrations, not to the section list", async () => {
    openAt("/team?settings=telegram", { link: NOT_LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    const [back] = view.getAllByRole("button", { name: "Back to Integrations" });
    fireEvent.click(back as HTMLElement);
    expect(window.location.search).toBe("?settings=integrations");
  });
});

describe("notifications section and Telegram", () => {
  test("hides the Telegram switch until a chat is linked and points to Integrations", async () => {
    openAt("/team?settings=notifications", { link: NOT_LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    expect(await view.findByRole("switch", { name: "fixture: Email" })).toBeDefined();
    const hint = await view.findByRole("button", { name: "link it under Integrations" });
    expect(view.queryByRole("switch", { name: "fixture: Telegram" })).toBeNull();
    fireEvent.click(hint);
    expect(window.location.search).toBe("?settings=integrations");
  });

  test("shows the Telegram switch once a chat is linked", async () => {
    openAt("/team?settings=notifications", { link: LINKED, code: issuedCode(MINUTE_MS) });
    const view = await dialog();
    expect(await view.findByRole("switch", { name: "fixture: Telegram" })).toBeDefined();
    expect(view.queryByRole("button", { name: "link it under Integrations" })).toBeNull();
  });
});
