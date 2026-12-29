import { describe, expect, mock, test } from "bun:test";
import type { AuthPort } from "@anbase/auth-ui";
import { AUTH_METHODS, type AuthMethod } from "@khizana/shared/schemas";
import { screen } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import en from "../../../messages/en.json";
import { SignInScreen } from "./sign-in-screen";

const OK = { error: null };
const port: AuthPort = {
  emailCode: { send: mock(async () => OK), verify: mock(async () => OK) },
  emailLink: { send: mock(async () => OK) },
  social: { start: mock(async () => OK) },
};

function renderScreen(methods: readonly AuthMethod[]) {
  return renderWithProviders(<SignInScreen methods={methods} />, {
    authPort: port,
    strictMode: true,
  });
}

describe("sign-in methods the api switched on", () => {
  test("every built-in method: Google, the email code and the link fallback", () => {
    const calls = stubFetch(() => json({}));
    renderScreen([AUTH_METHODS.google, AUTH_METHODS.emailOtp, AUTH_METHODS.magicLink]);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Send me a code" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Email me a sign-in link instead" })).toBeDefined();
    expect(screen.getByText("or")).toBeDefined();
    expect(calls).toHaveLength(0);
  });

  test("Google alone: no email field and no divider", () => {
    renderScreen([AUTH_METHODS.google]);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("or")).toBeNull();
    expect(screen.getByText(en.signIn.descriptionGoogle)).toBeDefined();
  });

  test("the email code alone: no Google button and no link fallback", () => {
    renderScreen([AUTH_METHODS.emailOtp]);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(screen.getByRole("button", { name: "Send me a code" })).toBeDefined();
    expect(screen.queryByRole("button", { name: /sign-in link/ })).toBeNull();
  });

  test("the link alone becomes the form's submit action", () => {
    renderScreen([AUTH_METHODS.magicLink]);
    const send = screen.getByRole("button", { name: "Email me a sign-in link" });
    expect(send.getAttribute("type")).toBe("submit");
    expect(screen.queryByRole("button", { name: "Send me a code" })).toBeNull();
  });
});
