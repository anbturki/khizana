import {
  type AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  STATUS_FOR_CODE,
  UnauthenticatedError,
} from "@anbase/errors";
import { isAPIError } from "better-auth/api";
import type { ORGANIZATION_ERROR_CODES } from "better-auth/client/plugins";

type OrganizationErrorCode = keyof typeof ORGANIZATION_ERROR_CODES;

const NOT_ALLOWED = "You can't make that change in this workspace.";
const NEEDS_OWNER = "A workspace needs at least one owner.";

const ERRORS_BY_CODE: Partial<Record<OrganizationErrorCode, () => AppError>> = {
  USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION: () =>
    new ConflictError("That person is already a member of this workspace."),
  USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION: () =>
    new ConflictError("That person already has a pending invitation to this workspace."),
  ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: () =>
    new ConflictError("This workspace has reached its member limit."),
  INVITATION_LIMIT_REACHED: () =>
    new ConflictError("This workspace has reached its invitation limit."),
  YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS: () =>
    new ConflictError("You have reached the most workspaces you can have."),
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER: () => new ConflictError(NEEDS_OWNER),
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER: () => new ConflictError(NEEDS_OWNER),
  YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER: () => new ForbiddenError(NOT_ALLOWED),
  MEMBER_NOT_FOUND: () => new NotFoundError(),
  ORGANIZATION_NOT_FOUND: () => new NotFoundError(),
};

const ERRORS_BY_STATUS = new Map<number, () => AppError>([
  [STATUS_FOR_CODE.bad_request, () => new BadRequestError("That change can't be made.")],
  [STATUS_FOR_CODE.unauthenticated, () => new UnauthenticatedError()],
  [STATUS_FOR_CODE.forbidden, () => new ForbiddenError(NOT_ALLOWED)],
  [STATUS_FOR_CODE.not_found, () => new NotFoundError()],
]);

function isMappedCode(code: string): code is OrganizationErrorCode {
  return Object.hasOwn(ERRORS_BY_CODE, code);
}

function errorForCode(code: string | undefined): (() => AppError) | undefined {
  if (code === undefined || !isMappedCode(code)) return undefined;
  return ERRORS_BY_CODE[code];
}

// Our own copy, never better-auth's: its messages name organizations and its internals.
function translated(error: unknown): unknown {
  if (!isAPIError(error)) return error;
  const make = errorForCode(error.body?.code) ?? ERRORS_BY_STATUS.get(error.statusCode);
  return make === undefined ? error : make();
}

/** Runs one better-auth call, answering its refusals in this product's words. */
export async function withProductErrors<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw translated(error);
  }
}
