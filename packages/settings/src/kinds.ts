import { z } from "zod";

export const MINI_APPS = ["work", "gym", "mailbox", "client-call-practice"] as const;
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export const EMAIL_PROVIDERS = ["logging", "smtp", "mailpit"] as const;
export type EmailProvider = (typeof EMAIL_PROVIDERS)[number];
export const SMTP_SECURITIES = ["starttls", "tls", "none"] as const;
export const STORAGE_PROVIDERS = ["local", "s3"] as const;
export type StorageProvider = (typeof STORAGE_PROVIDERS)[number];
export const SIGN_UP_POLICIES = ["owner", "allowed", "open"] as const;
export type SignUpPolicy = (typeof SIGN_UP_POLICIES)[number];
export const SIGN_IN_METHODS = ["google", "email_otp", "magic_link"] as const;
export const BACKUP_TARGETS = ["s3"] as const;
export type BackupTarget = (typeof BACKUP_TARGETS)[number];
export const MAIL_PROVISIONERS = ["cloudflare"] as const;

const KEY_BYTES = 32;
const SECRET_MIN_CHARS = 32;
const LIST_SEPARATOR = ",";

function isKey(value: string): boolean {
  return /^[A-Za-z0-9+/]+={0,2}$/.test(value) && atob(value).length === KEY_BYTES;
}

export function splitList(value: string): string[] {
  return value
    .split(LIST_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

function isJson(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

function listOf(item: z.ZodType<string>, message: string) {
  return z
    .string()
    .refine((value) => splitList(value).every((entry) => item.safeParse(entry).success), message);
}

const DOMAIN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

/** What a setting's value must look like; every value arrives as text. */
export const SHAPES = {
  text: z.string().trim().min(1, "Must not be blank."),
  secret: z.string().min(1, "Must not be blank."),
  sessionSecret: z.string().min(SECRET_MIN_CHARS, `At least ${SECRET_MIN_CHARS} characters.`),
  key: z.string().refine(isKey, `Base64 of ${KEY_BYTES} random bytes (openssl rand -base64 32).`),
  url: z.url({ protocol: /^https?$/, error: "A full http:// or https:// address." }),
  origins: listOf(
    z.url({ protocol: /^https?$/ }),
    "Full http:// or https:// addresses, comma separated.",
  ),
  proxies: listOf(
    z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]),
    "IP addresses or ranges like 10.0.0.0/8, comma separated.",
  ),
  email: z.email("An email address."),
  emails: listOf(z.email(), "Email addresses, comma separated."),
  domains: listOf(z.string().regex(DOMAIN), "Domains like example.com, comma separated."),
  port: z.coerce.number("A port number.").int().min(1).max(65_535),
  count: z.coerce.number("A whole number, 0 or more.").int().nonnegative(),
  positive: z.coerce.number("A whole number, 1 or more.").int().positive(),
  // The API reads a whole upload into memory and Bun stops a request body at 128 MB.
  fileMegabytes: z.coerce.number("A whole number from 1 to 100.").int().min(1).max(100),
  json: z.string().refine(isJson, "Must be valid JSON."),
  database: z.url({ protocol: /^postgres(ql)?$/, error: "A postgres:// address." }),
} as const;

export function choice(values: readonly [string, ...string[]]) {
  return z.enum(values, `One of: ${values.join(", ")}.`);
}

export function choices(values: readonly [string, ...string[]]) {
  return listOf(z.enum(values), `Any of: ${values.join(", ")}, comma separated.`);
}
