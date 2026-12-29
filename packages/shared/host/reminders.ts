export const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const REMINDER_KEY_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
export const REMINDER_LIMITS = { labelMaxChars: 80, perAppMax: 10 } as const;
