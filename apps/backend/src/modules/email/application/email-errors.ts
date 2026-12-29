import {
  ConflictError,
  ForbiddenError,
  ProviderFailureError,
  RateLimitedError,
  UnprocessableError,
} from "@anbase/errors";

export const EMAIL_ERROR_CODES = {
  domainUnavailable: "email.domain_unavailable",
  domainNotProvisioned: "email.domain_not_provisioned",
  senderNotAllowed: "email.sender_not_allowed",
  quota: "email.quota",
  providerQuota: "email.provider_quota",
  sendFailed: "email.send_failed",
  allRejected: "email.all_rejected",
  provisioningUnavailable: "email.provisioning_unavailable",
  outsideZone: "email.domain_outside_zone",
  provisioningFailed: "email.provisioning_failed",
  provisioningRateLimited: "email.provisioning_rate_limited",
  routingLimit: "email.routing_limit",
  domainReserved: "email.domain_reserved",
  domainInvalid: "email.domain_invalid",
} as const;
export type EmailErrorCode = (typeof EMAIL_ERROR_CODES)[keyof typeof EMAIL_ERROR_CODES];

export function domainUnavailable(): ConflictError {
  return new ConflictError(
    "This mail domain is held by another app or workspace.",
    undefined,
    EMAIL_ERROR_CODES.domainUnavailable,
  );
}

export function domainNotProvisioned(): ForbiddenError {
  return new ForbiddenError(
    "This mail domain is not set up for this workspace.",
    undefined,
    EMAIL_ERROR_CODES.domainNotProvisioned,
  );
}

export function senderNotAllowed(): ForbiddenError {
  return new ForbiddenError(
    "Mail can only be sent from a domain this app claimed and that is ready for sending.",
    undefined,
    EMAIL_ERROR_CODES.senderNotAllowed,
  );
}

export function quotaReached(retryAfterMs: number): RateLimitedError {
  return new RateLimitedError(
    retryAfterMs,
    "The sending limit is reached. Try again later.",
    undefined,
    EMAIL_ERROR_CODES.quota,
  );
}

export function providerQuota(): RateLimitedError {
  return new RateLimitedError(
    undefined,
    "The mail provider is refusing more mail right now. Try again later.",
    undefined,
    EMAIL_ERROR_CODES.providerQuota,
  );
}

export function sendFailed(): ProviderFailureError {
  return new ProviderFailureError(
    "The mail could not be sent.",
    undefined,
    EMAIL_ERROR_CODES.sendFailed,
  );
}

export function allRejected(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "to", message: "The mail provider accepted none of the recipients." }],
    "No recipient was accepted.",
    undefined,
    EMAIL_ERROR_CODES.allRejected,
  );
}

export function provisioningUnavailable(): ForbiddenError {
  return new ForbiddenError(
    "Mail domains cannot be set up from Khizana here.",
    undefined,
    EMAIL_ERROR_CODES.provisioningUnavailable,
  );
}

export function domainOutsideZone(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "name", message: "Must be one name directly under the configured zone." }],
    "This domain cannot be set up from Khizana.",
    undefined,
    EMAIL_ERROR_CODES.outsideZone,
  );
}

export function provisioningFailed(): ProviderFailureError {
  return new ProviderFailureError(
    "The mail domain could not be set up.",
    undefined,
    EMAIL_ERROR_CODES.provisioningFailed,
  );
}

export function provisioningRateLimited(retryAfterMs: number | undefined): RateLimitedError {
  return new RateLimitedError(
    retryAfterMs,
    "The DNS provider is refusing more changes right now. Try again later.",
    undefined,
    EMAIL_ERROR_CODES.provisioningRateLimited,
  );
}

export function routingLimitReached(): ConflictError {
  return new ConflictError(
    "This domain has reached its limit of routed addresses. Release one first.",
    undefined,
    EMAIL_ERROR_CODES.routingLimit,
  );
}

export function domainReserved(): ForbiddenError {
  return new ForbiddenError(
    "This domain is reserved and cannot be set up from Khizana.",
    undefined,
    EMAIL_ERROR_CODES.domainReserved,
  );
}

export function domainInvalid(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "name", message: "Must be a domain name of lowercase labels." }],
    "This is not a domain name.",
    undefined,
    EMAIL_ERROR_CODES.domainInvalid,
  );
}
