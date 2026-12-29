import { describe, expect, mock, test } from "bun:test";
import type { AuthPort } from "@anbase/auth-ui";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/render";
import { SignInPanel } from "./sign-in-panel";

const OK = { error: null };

type SendCode = NonNullable<AuthPort["emailCode"]>["send"];
type SendLink = NonNullable<AuthPort["emailLink"]>["send"];

function fakePort() {
  const sendCode = mock<SendCode>(async () => OK);
  const sendLink = mock<SendLink>(async () => OK);
  const port: AuthPort = {
    emailCode: { send: sendCode, verify: mock(async () => OK) },
    emailLink: { send: sendLink },
    social: { start: mock(async () => OK) },
  };
  return { port, sendCode, sendLink };
}

function enterEmail(email: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
}

describe("sign-in", () => {
  test("one email field, a code as the primary action, a link as the fallback, no password", () => {
    const { container } = renderWithProviders(<SignInPanel />, { authPort: fakePort().port });
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to Khizana" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDefined();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Send me a code" }).getAttribute("type")).toBe(
      "submit",
    );
    expect(screen.getByRole("button", { name: "Email me a sign-in link instead" })).toBeDefined();
    expect(container.querySelector("input[type=password]")).toBeNull();
  });

  test("a sent code opens the code step with one-time-code autofill and a resend cooldown", async () => {
    const { port, sendCode } = fakePort();
    renderWithProviders(<SignInPanel />, { authPort: port });
    enterEmail("sam@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));

    const codeInput = await screen.findByLabelText("Sign-in code");
    expect(sendCode).toHaveBeenCalledWith({ identifier: "sam@example.test" });
    expect(codeInput.getAttribute("autocomplete")).toBe("one-time-code");
    expect(codeInput.getAttribute("inputmode")).toBe("numeric");
    const resend = screen.getByRole("button", { name: /Resend code in \d+s/ });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("sam@example.test")).toBeDefined();
  });

  test("changing the email goes back with the address kept", async () => {
    renderWithProviders(<SignInPanel />, { authPort: fakePort().port });
    enterEmail("sam@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use a different email" }));
    const email = await screen.findByLabelText("Email");
    expect((email as HTMLInputElement).value).toBe("sam@example.test");
  });

  test("the link fallback sends a link back to this page and says where it went", async () => {
    const { port, sendLink, sendCode } = fakePort();
    renderWithProviders(<SignInPanel />, { authPort: port });
    enterEmail("sam@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Email me a sign-in link instead" }));

    await waitFor(() => expect(sendLink).toHaveBeenCalledTimes(1));
    expect(sendLink.mock.calls[0]?.[0]).toMatchObject({ identifier: "sam@example.test" });
    expect(sendCode).not.toHaveBeenCalled();
    expect(await screen.findByText(/We sent a sign-in link to/)).toBeDefined();
  });

  test("an invalid address sends nothing", async () => {
    const { port, sendCode } = fakePort();
    renderWithProviders(<SignInPanel />, { authPort: port });
    enterEmail("not-an-email");
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeDefined();
    expect(sendCode).not.toHaveBeenCalled();
  });
});
