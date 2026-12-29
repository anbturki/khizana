import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError } from "@anbase/errors";
import type { InstallationStatus } from "@khizana/shared/host";
import { type LifecycleCommand, nextStatus, type Transition, transition } from "./lifecycle";

type Cell = [InstallationStatus | null, LifecycleCommand, Transition];

const cells: Cell[] = [
  [null, "install", { kind: "to", status: "installed" }],
  [null, "enable", { kind: "not_found" }],
  [null, "disable", { kind: "not_found" }],
  [null, "uninstall", { kind: "not_found" }],
  ["installed", "install", { kind: "conflict" }],
  ["installed", "enable", { kind: "no_change" }],
  ["installed", "disable", { kind: "to", status: "disabled" }],
  ["installed", "uninstall", { kind: "to", status: "uninstalled" }],
  ["disabled", "install", { kind: "conflict" }],
  ["disabled", "enable", { kind: "to", status: "installed" }],
  ["disabled", "disable", { kind: "no_change" }],
  ["disabled", "uninstall", { kind: "to", status: "uninstalled" }],
  ["uninstalled", "install", { kind: "to", status: "installed" }],
  ["uninstalled", "enable", { kind: "conflict" }],
  ["uninstalled", "disable", { kind: "conflict" }],
  ["uninstalled", "uninstall", { kind: "no_change" }],
];

describe("transition", () => {
  test.each(cells)("%p + %s", (current, command, expected) => {
    expect(transition(current, command)).toEqual(expected);
  });
});

describe("nextStatus", () => {
  test("a move returns the status and no change returns null", () => {
    expect(nextStatus({ kind: "to", status: "disabled" })).toBe("disabled");
    expect(nextStatus({ kind: "no_change" })).toBeNull();
  });

  test("a conflict is 409 and a missing installation is 404", () => {
    expect(() => nextStatus({ kind: "conflict" })).toThrow(ConflictError);
    expect(() => nextStatus({ kind: "not_found" })).toThrow(NotFoundError);
  });
});
