import { describe, expect, test } from "bun:test";
import { ForbiddenError, statusFor, toErrorBody } from "@anbase/errors";
import { HOST_PERMISSIONS } from "@khizana/shared/host";
import { HOST_ERROR_CODES, PermissionNotGrantedError } from "./errors";
import { createGrantView, requirePermission } from "./permissions";

describe("grant view", () => {
  test("has only the granted permissions", () => {
    const grants = createGrantView(["references.read"]);
    const granted = HOST_PERMISSIONS.filter((permission) => grants.has(permission));
    expect(granted).toEqual(["references.read"]);
  });

  test("an empty grant has nothing", () => {
    const grants = createGrantView([]);
    expect(HOST_PERMISSIONS.some((permission) => grants.has(permission))).toBe(false);
  });
});

describe("requirePermission", () => {
  test("passes a granted permission", () => {
    expect(() =>
      requirePermission(createGrantView(["search.write"]), "search.write"),
    ).not.toThrow();
  });

  test("rejects a permission that is not granted", () => {
    const grants = createGrantView(["references.read"]);
    expect(() => requirePermission(grants, "references.write")).toThrow(PermissionNotGrantedError);
  });

  test("the rejection is a 403 with the host code and the permission as detail", () => {
    const error = new PermissionNotGrantedError("search.write");
    expect(error).toBeInstanceOf(ForbiddenError);
    expect(statusFor(error)).toBe(403);
    expect(toErrorBody(error, "req_1")).toMatchObject({
      code: HOST_ERROR_CODES.permissionNotGranted,
      requestId: "req_1",
      message: expect.stringContaining("search.write"),
      detail: { permission: "search.write" },
    });
  });
});
