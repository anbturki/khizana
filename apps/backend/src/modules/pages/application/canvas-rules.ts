import { UnprocessableError } from "@anbase/errors";
import { PAGE_ERROR_CODES, type PageKind } from "@khizana/shared/host";

const VALIDATION_FAILED = "Validation failed.";

/** A board read or edit of a page whose kind has no boards. */
export function noBoards(kind: PageKind): UnprocessableError {
  return new UnprocessableError(
    [{ path: "pageId", message: `A ${kind} page has no boards; edit its markdown instead.` }],
    VALIDATION_FAILED,
    { kind },
    PAGE_ERROR_CODES.kindMismatch,
  );
}

export function unknownBoard(path: string, boardId: string): UnprocessableError {
  return new UnprocessableError(
    [{ path, message: `No board of this page has the id ${boardId}.` }],
    VALIDATION_FAILED,
    { boardId },
    PAGE_ERROR_CODES.unknownBoard,
  );
}

export function lastBoard(path: string): UnprocessableError {
  return new UnprocessableError(
    [{ path, message: "A canvas keeps at least one board." }],
    VALIDATION_FAILED,
    undefined,
    PAGE_ERROR_CODES.lastBoard,
  );
}

export function findNotFound(path: string, target: string): UnprocessableError {
  return new UnprocessableError(
    [{ path, message: `find matches nothing in ${target}; read it again and resend.` }],
    VALIDATION_FAILED,
    { matches: 0 },
    PAGE_ERROR_CODES.findNotFound,
  );
}

export function findAmbiguous(path: string, target: string, matches: number): UnprocessableError {
  const message =
    `find matches ${matches} times in ${target}; send a longer find that matches once, ` +
    "or set all to replace every match.";
  return new UnprocessableError(
    [{ path, message }],
    VALIDATION_FAILED,
    { matches },
    PAGE_ERROR_CODES.findAmbiguous,
  );
}
