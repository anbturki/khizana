import { ProviderFailureError, UnprocessableError, type ValidationIssue } from "@anbase/errors";
import { DATA_TRANSFER_LIMITS, TRANSFER_ERROR_CODES } from "@khizana/shared/host";

export function badFormat(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "body", message: "This is not a Khizana data file of a version this host reads." }],
    undefined,
    undefined,
    TRANSFER_ERROR_CODES.badFormat,
  );
}

export function tooLarge(): UnprocessableError {
  return new UnprocessableError(
    [
      {
        path: "items",
        message: `At most ${DATA_TRANSFER_LIMITS.maxItems} items and ${DATA_TRANSFER_LIMITS.maxBytes} bytes per file.`,
      },
    ],
    undefined,
    undefined,
    TRANSFER_ERROR_CODES.tooLarge,
  );
}

export function invalidItems(issues: readonly ValidationIssue[]): UnprocessableError {
  return new UnprocessableError(issues, undefined, undefined, TRANSFER_ERROR_CODES.invalidItems);
}

export function badResult(): ProviderFailureError {
  return new ProviderFailureError(
    "The app answered in an unexpected shape.",
    undefined,
    TRANSFER_ERROR_CODES.badResult,
  );
}
