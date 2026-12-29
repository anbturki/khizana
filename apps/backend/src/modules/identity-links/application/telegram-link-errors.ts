import { ConflictError } from "@anbase/errors";
import { TELEGRAM_LINK_ERROR_CODES } from "@khizana/shared/host";

export function codeExpired(): ConflictError {
  return new ConflictError(
    "This link code has expired. Ask for a new one in Settings.",
    undefined,
    TELEGRAM_LINK_ERROR_CODES.codeExpired,
  );
}

export function codeUsed(): ConflictError {
  return new ConflictError(
    "This link code was already used. Ask for a new one in Settings.",
    undefined,
    TELEGRAM_LINK_ERROR_CODES.codeUsed,
  );
}

export function chatInUse(): ConflictError {
  return new ConflictError(
    "This Telegram account is linked to another Khizana account. Unlink it there first.",
    undefined,
    TELEGRAM_LINK_ERROR_CODES.chatInUse,
  );
}
