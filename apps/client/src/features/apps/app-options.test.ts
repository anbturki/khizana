import { describe, expect, test } from "bun:test";
import { installationOf } from "@/test/catalog-fixtures";
import { appOptions } from "./app-options";

const ids = (options: ReturnType<typeof appOptions>) => options.map(({ id }) => id);

describe("app options", () => {
  test("a member can hide a shown app and see its permissions; nothing else", () => {
    const options = appOptions(installationOf("a", "A"), false);
    expect(options).toEqual([
      { id: "hide", locked: false },
      { id: "permissions", locked: false },
    ]);
  });

  test("an app the workspace requires keeps Hide, locked, so the menu can say why", () => {
    const required = installationOf("a", "A", { activationPolicy: "required" });
    expect(appOptions(required, false)[0]).toEqual({ id: "hide", locked: true });
  });

  test("an opt-in app the member has not turned on offers Show", () => {
    const optIn = installationOf("a", "A", { activationPolicy: "opt_in", shown: false });
    expect(ids(appOptions(optIn, false))).toEqual(["show", "permissions"]);
  });

  test("owners also turn the app off or on and uninstall it", () => {
    expect(ids(appOptions(installationOf("a", "A"), true))).toEqual([
      "hide",
      "permissions",
      "turn_off",
      "uninstall",
      "delete_data",
    ]);
    const off = installationOf("a", "A", { status: "disabled", accessible: false, shown: false });
    expect(ids(appOptions(off, true))).toEqual([
      "permissions",
      "turn_on",
      "uninstall",
      "delete_data",
    ]);
  });

  test("an app waiting for consent offers no visibility choice", () => {
    const waiting = installationOf("a", "A", {
      status: "needs_consent",
      accessible: false,
      shown: false,
    });
    expect(ids(appOptions(waiting, true))).toEqual([
      "permissions",
      "turn_off",
      "uninstall",
      "delete_data",
    ]);
  });
});
