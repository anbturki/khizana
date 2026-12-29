export const TELEGRAM_LINK_STATUSES = {
  linked: "linked",
  notLinked: "not_linked",
  unavailable: "unavailable",
} as const;
export type TelegramLinkStatus =
  (typeof TELEGRAM_LINK_STATUSES)[keyof typeof TELEGRAM_LINK_STATUSES];

export const TELEGRAM_LINK_ERROR_CODES = {
  codeExpired: "telegram_link.code_expired",
  codeUsed: "telegram_link.code_used",
  chatInUse: "telegram_link.chat_in_use",
} as const;
export type TelegramLinkErrorCode =
  (typeof TELEGRAM_LINK_ERROR_CODES)[keyof typeof TELEGRAM_LINK_ERROR_CODES];

export const TELEGRAM_LINK_LIMITS = {
  codeTtlMs: 600_000,
  issuesPerWindow: 5,
  attemptsPerChatPerWindow: 10,
  rateWindowMs: 600_000,
} as const;

export const TELEGRAM_LINK_ENV_KEYS = { botUsername: "TELEGRAM_BOT_USERNAME" } as const;
