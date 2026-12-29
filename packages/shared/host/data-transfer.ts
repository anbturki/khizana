export const TRANSFER_FORMAT = "khizana.data";
export const TRANSFER_VERSION = 1;
export const TRANSFER_ID_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

export const DATA_TRANSFER_LIMITS = {
  maxItems: 5_000,
  maxBytes: 5_000_000,
  perAppMax: 10,
} as const;

export const TRANSFER_ERROR_CODES = {
  badFormat: "data_transfer.bad_format",
  tooLarge: "data_transfer.too_large",
  invalidItems: "data_transfer.invalid_items",
  badResult: "data_transfer.bad_result",
} as const;
