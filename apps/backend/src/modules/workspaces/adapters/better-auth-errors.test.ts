import { describe, expect, test } from "bun:test";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from "@anbase/errors";
import { APIError } from "better-auth";
import { withProductErrors } from "./better-auth-errors";

const LIBRARY_WORD = /organization/i;

function refusal(error: unknown) {
  return withProductErrors(async () => {
    throw error;
  });
}

describe("withProductErrors", () => {
  test.each([
    {
      code: "USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION",
      status: "BAD_REQUEST",
      as: ConflictError,
    },
    {
      code: "YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER",
      status: "BAD_REQUEST",
      as: ConflictError,
    },
    {
      code: "YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER",
      status: "UNAUTHORIZED",
      as: ForbiddenError,
    },
    { code: "MEMBER_NOT_FOUND", status: "BAD_REQUEST", as: NotFoundError },
  ] as const)("$code becomes $as.name in the product's words", async ({ code, status, as }) => {
    const attempt = refusal(APIError.from(status, { code, message: `library says ${code}` }));

    await expect(attempt).rejects.toBeInstanceOf(as);
    await expect(attempt).rejects.not.toHaveProperty(
      "message",
      expect.stringMatching(LIBRARY_WORD),
    );
  });

  test.each([
    { status: "FORBIDDEN", as: ForbiddenError },
    { status: "UNAUTHORIZED", as: UnauthenticatedError },
    { status: "BAD_REQUEST", as: BadRequestError },
    { status: "NOT_FOUND", as: NotFoundError },
  ] as const)("a $status refusal with no known code becomes $as.name", async ({ status, as }) => {
    const attempt = refusal(
      new APIError(status, { message: "You are not a member of this organization." }),
    );

    await expect(attempt).rejects.toBeInstanceOf(as);
    await expect(attempt).rejects.not.toHaveProperty(
      "message",
      expect.stringMatching(LIBRARY_WORD),
    );
  });

  test("anything else is rethrown as it was, so the error plugin masks it", async () => {
    const serverError = new APIError("INTERNAL_SERVER_ERROR", { message: "boom" });
    const plain = new Error("driver exploded");

    await expect(refusal(serverError)).rejects.toBe(serverError);
    await expect(refusal(plain)).rejects.toBe(plain);
  });

  test("a call that succeeds returns its value", async () => {
    expect(await withProductErrors(async () => 42)).toBe(42);
  });
});
